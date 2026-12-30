ALTER TABLE public.sponsors
  ADD COLUMN crm_external_id text,
  ADD COLUMN integration_version integer NOT NULL DEFAULT 1,
  ADD COLUMN cancelled_at timestamptz;

CREATE UNIQUE INDEX sponsors_edition_crm_external_id_unique
  ON public.sponsors (edition, crm_external_id) WHERE crm_external_id IS NOT NULL;

CREATE TABLE public.sponsorship_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sponsor_id uuid NOT NULL,
  version integer NOT NULL,
  actor_id uuid,
  source text NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now(),
  snapshot jsonb NOT NULL
);
ALTER TABLE public.sponsorship_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sponsorship_audit FROM PUBLIC, anon, authenticated;

CREATE FUNCTION private.audit_sponsorship() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.integration_version := OLD.integration_version + 1;
    NEW.updated_at := now();
    IF NEW.cancelled_at IS DISTINCT FROM OLD.cancelled_at THEN NEW.status := 'draft'; END IF;
  END IF;
  IF NEW.cancelled_at IS NOT NULL THEN NEW.status := 'draft'; END IF;
  INSERT INTO public.sponsorship_audit(sponsor_id, version, actor_id, source, snapshot)
  VALUES (NEW.id, NEW.integration_version,
    NULLIF(current_setting('app.sponsorship_actor', true), '')::uuid,
    COALESCE(NULLIF(current_setting('app.sponsorship_source', true), ''), 'direct'),
    to_jsonb(NEW));
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.audit_sponsorship() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER z_audit_sponsorship BEFORE INSERT OR UPDATE ON public.sponsors
  FOR EACH ROW EXECUTE FUNCTION private.audit_sponsorship();

ALTER POLICY "Sponsors are viewable by everyone" ON public.sponsors
  USING (cancelled_at IS NULL AND status IN ('published', 'needs_review'));
ALTER POLICY "Assigned contacts and admins can read sponsor drafts" ON public.sponsors
  USING ((SELECT private.is_global_admin((SELECT auth.uid()))) OR
    (cancelled_at IS NULL AND EXISTS (SELECT 1 FROM public.sponsor_users su
      WHERE su.sponsor_id = sponsors.id AND su.user_id = (SELECT auth.uid()))));
CREATE FUNCTION private.sponsorship_is_active(p_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.sponsors WHERE id = p_id AND cancelled_at IS NULL)
$$;
REVOKE ALL ON FUNCTION private.sponsorship_is_active(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.sponsorship_is_active(uuid) TO authenticated;

ALTER POLICY "Users can see their own sponsor assignments" ON public.sponsor_users
  USING (user_id = (SELECT auth.uid()) AND private.sponsorship_is_active(sponsor_id));
ALTER POLICY "Job offers are viewable by everyone" ON public.job_offers
  USING (EXISTS (SELECT 1 FROM public.sponsors s WHERE s.id = job_offers.sponsor_id));

CREATE FUNCTION public.upsert_crm_sponsorship(
  p_external_id text, p_edition text, p_expected_version integer,
  p_sponsor_id uuid, p_name text, p_category_id integer, p_cancelled boolean, p_operation text
) RETURNS TABLE(outcome text, sponsor_id uuid, version integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE s public.sponsors%ROWTYPE;
BEGIN
  IF p_operation NOT IN ('create', 'update', 'cancel') OR p_operation IS NULL THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid, NULL::integer; RETURN;
  END IF;
  IF p_external_id IS NULL OR length(btrim(p_external_id)) NOT BETWEEN 1 AND 255
    OR p_edition IS NULL OR p_edition !~ '^20[0-9]{2}$'
    OR p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 2 AND 255
    OR p_cancelled IS NULL OR NOT EXISTS (SELECT 1 FROM public.sponsor_categories c WHERE c.id = p_category_id) THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid, NULL::integer; RETURN;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_edition || ':' || btrim(p_external_id), 0));
  SELECT * INTO s FROM public.sponsors WHERE edition = p_edition AND crm_external_id = btrim(p_external_id) FOR UPDATE;
  IF FOUND THEN
    IF p_sponsor_id IS NOT NULL AND p_sponsor_id <> s.id THEN
      RETURN QUERY SELECT 'conflict'::text, s.id, s.integration_version; RETURN;
    END IF;
    IF p_operation = 'create' THEN
      IF s.name = btrim(p_name) AND s.category_id = p_category_id AND (s.cancelled_at IS NOT NULL) = p_cancelled THEN
        RETURN QUERY SELECT 'confirmed'::text, s.id, s.integration_version;
      ELSE
        RETURN QUERY SELECT 'conflict'::text, s.id, s.integration_version;
      END IF;
      RETURN;
    END IF;
    IF p_expected_version IS NULL OR p_expected_version <> s.integration_version THEN
      RETURN QUERY SELECT 'conflict'::text, s.id, s.integration_version; RETURN;
    END IF;
  ELSIF p_operation <> 'create' THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::uuid, NULL::integer; RETURN;
  ELSIF p_sponsor_id IS NOT NULL THEN
    SELECT * INTO s FROM public.sponsors WHERE id = p_sponsor_id FOR UPDATE;
    IF NOT FOUND THEN RETURN QUERY SELECT 'not_found'::text, NULL::uuid, NULL::integer; RETURN; END IF;
    IF s.edition <> p_edition OR s.crm_external_id IS NOT NULL OR p_expected_version IS NULL OR p_expected_version <> s.integration_version OR s.name <> btrim(p_name) OR s.category_id <> p_category_id OR (s.cancelled_at IS NOT NULL) <> p_cancelled THEN
      RETURN QUERY SELECT 'conflict'::text, s.id, s.integration_version; RETURN;
    END IF;
  ELSE
    IF p_expected_version IS NOT NULL THEN RETURN QUERY SELECT 'not_found'::text, NULL::uuid, NULL::integer; RETURN; END IF;
    IF EXISTS (SELECT 1 FROM public.sponsors x WHERE x.edition = p_edition AND lower(btrim(x.name)) = lower(btrim(p_name))) THEN
      RETURN QUERY SELECT 'conflict'::text, NULL::uuid, NULL::integer; RETURN;
    END IF;
    PERFORM set_config('app.sponsorship_source', 'crm', true);
    INSERT INTO public.sponsors (edition, crm_external_id, name, category_id, status, cancelled_at)
      VALUES (p_edition, btrim(p_external_id), btrim(p_name), p_category_id, 'draft', CASE WHEN p_cancelled THEN now() END)
      RETURNING * INTO s;
    RETURN QUERY SELECT 'created'::text, s.id, s.integration_version; RETURN;
  END IF;
  IF p_operation = 'update' AND (s.cancelled_at IS NOT NULL) <> p_cancelled THEN
    RETURN QUERY SELECT 'conflict'::text, s.id, s.integration_version; RETURN;
  END IF;
  IF p_operation = 'cancel' AND NOT p_cancelled THEN
    RETURN QUERY SELECT 'invalid'::text, s.id, s.integration_version; RETURN;
  END IF;
  IF p_operation = 'cancel' THEN p_name := s.name; p_category_id := s.category_id; END IF;
  PERFORM set_config('app.sponsorship_source', 'crm', true);
  UPDATE public.sponsors SET crm_external_id = btrim(p_external_id), name = btrim(p_name),
    category_id = p_category_id, cancelled_at = CASE WHEN p_cancelled THEN COALESCE(s.cancelled_at, now()) ELSE NULL END,
    updated_at = now() WHERE id = s.id RETURNING * INTO s;
  RETURN QUERY SELECT 'updated'::text, s.id, s.integration_version;
END $$;
REVOKE ALL ON FUNCTION public.upsert_crm_sponsorship(text,text,integer,uuid,text,integer,boolean,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_crm_sponsorship(text,text,integer,uuid,text,integer,boolean,text) TO service_role;

CREATE FUNCTION public.admin_save_sponsorship(
  p_sponsor_id uuid, p_expected_version integer, p_fields jsonb, p_contacts jsonb, p_actor uuid
) RETURNS TABLE(outcome text, sponsor_id uuid, version integer, previous_edition text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE s public.sponsors%ROWTYPE; old_edition text; contact jsonb;
BEGIN
  IF jsonb_typeof(p_fields) <> 'object' OR jsonb_typeof(p_contacts) <> 'array' OR p_actor IS NULL
    OR NOT private.is_global_admin(p_actor) THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid, NULL::integer, NULL::text; RETURN;
  END IF;
  PERFORM set_config('app.sponsorship_source', 'admin', true);
  PERFORM set_config('app.sponsorship_actor', p_actor::text, true);
  IF p_expected_version IS NULL THEN
    INSERT INTO public.sponsors (id, name, edition, category_id, max_job_offers_override, status,
      internal_owner_user_id, website, logo_url, description, twitter, linkedin, bluesky, instagram, cancelled_at)
    VALUES (COALESCE(p_sponsor_id, gen_random_uuid()), btrim(p_fields->>'name'), p_fields->>'edition', (p_fields->>'category_id')::integer,
      (p_fields->>'max_job_offers_override')::integer, (p_fields->>'status')::public.sponsor_status,
      NULLIF(p_fields->>'internal_owner_user_id', '')::uuid, p_fields->>'website', p_fields->>'logo_url',
      p_fields->>'description', p_fields->>'twitter', p_fields->>'linkedin', p_fields->>'bluesky', p_fields->>'instagram',
      CASE WHEN COALESCE((p_fields->>'cancelled')::boolean, false) THEN now() END)
    RETURNING * INTO s;
  ELSE
    SELECT * INTO s FROM public.sponsors WHERE id = p_sponsor_id FOR UPDATE;
    IF NOT FOUND THEN RETURN QUERY SELECT 'not_found'::text, NULL::uuid, NULL::integer, NULL::text; RETURN; END IF;
    IF p_expected_version IS NULL OR p_expected_version <> s.integration_version THEN
      RETURN QUERY SELECT 'conflict'::text, s.id, s.integration_version, s.edition::text; RETURN;
    END IF;
    IF s.crm_external_id IS NOT NULL AND s.edition <> p_fields->>'edition' THEN
      RETURN QUERY SELECT 'conflict'::text, s.id, s.integration_version, s.edition::text; RETURN;
    END IF;
    old_edition := s.edition;
    UPDATE public.sponsors SET name = btrim(p_fields->>'name'), edition = p_fields->>'edition',
      category_id = (p_fields->>'category_id')::integer, max_job_offers_override = (p_fields->>'max_job_offers_override')::integer,
      status = (p_fields->>'status')::public.sponsor_status,
      internal_owner_user_id = NULLIF(p_fields->>'internal_owner_user_id', '')::uuid,
      website = p_fields->>'website', logo_url = p_fields->>'logo_url', description = p_fields->>'description',
      twitter = p_fields->>'twitter', linkedin = p_fields->>'linkedin', bluesky = p_fields->>'bluesky', instagram = p_fields->>'instagram',
      cancelled_at = CASE WHEN NOT (p_fields ? 'cancelled') THEN s.cancelled_at WHEN (p_fields->>'cancelled')::boolean THEN COALESCE(s.cancelled_at, now()) ELSE NULL END
      WHERE id = s.id RETURNING * INTO s;
    DELETE FROM public.sponsor_users WHERE public.sponsor_users.sponsor_id = s.id;
  END IF;
  FOR contact IN SELECT value FROM jsonb_array_elements(p_contacts) LOOP
    INSERT INTO public.sponsor_users(sponsor_id, email, name, user_id)
    VALUES (s.id, lower(btrim(contact->>'email')), NULLIF(btrim(contact->>'name'), ''), (SELECT u.id FROM auth.users u WHERE lower(u.email) = lower(btrim(contact->>'email')) AND u.email_confirmed_at IS NOT NULL ORDER BY u.created_at LIMIT 1));
  END LOOP;
  UPDATE public.sponsorship_audit SET snapshot = snapshot || jsonb_build_object('contact_count', jsonb_array_length(p_contacts))
    WHERE sponsorship_audit.sponsor_id = s.id AND sponsorship_audit.version = s.integration_version;
  RETURN QUERY SELECT CASE WHEN p_expected_version IS NULL THEN 'created' ELSE 'updated' END, s.id, s.integration_version, old_edition;
END $$;
REVOKE ALL ON FUNCTION public.admin_save_sponsorship(uuid,integer,jsonb,jsonb,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_save_sponsorship(uuid,integer,jsonb,jsonb,uuid) TO service_role;

CREATE FUNCTION private.touch_sponsor_for_contact() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE target_id uuid;
BEGIN
  IF current_setting('app.sponsorship_source', true) = 'admin' THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' AND NEW.sponsor_id IS NOT DISTINCT FROM OLD.sponsor_id
    AND NEW.email IS NOT DISTINCT FROM OLD.email AND NEW.name IS NOT DISTINCT FROM OLD.name THEN RETURN NULL; END IF;
  target_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.sponsor_id ELSE NEW.sponsor_id END;
  UPDATE public.sponsors SET updated_at = now() WHERE id = target_id;
  IF TG_OP = 'UPDATE' AND OLD.sponsor_id IS DISTINCT FROM NEW.sponsor_id THEN
    UPDATE public.sponsors SET updated_at = now() WHERE id = OLD.sponsor_id;
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION private.touch_sponsor_for_contact() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER touch_sponsor_for_contact AFTER INSERT OR UPDATE OR DELETE ON public.sponsor_users
  FOR EACH ROW EXECUTE FUNCTION private.touch_sponsor_for_contact();

CREATE FUNCTION private.touch_sponsors_for_category() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.max_job_offers IS DISTINCT FROM OLD.max_job_offers THEN
    UPDATE public.sponsors SET updated_at = now() WHERE category_id = NEW.id AND max_job_offers_override IS NULL;
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION private.touch_sponsors_for_category() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER touch_sponsors_for_category AFTER UPDATE OF max_job_offers ON public.sponsor_categories
  FOR EACH ROW EXECUTE FUNCTION private.touch_sponsors_for_category();
