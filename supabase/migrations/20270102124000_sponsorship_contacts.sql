DROP FUNCTION IF EXISTS public.upsert_crm_sponsorship(text,text,integer,uuid,text,integer,boolean,text);

CREATE OR REPLACE FUNCTION private.touch_sponsor_for_contact() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE target_id uuid;
BEGIN
  IF current_setting('app.sponsorship_source', true) IN ('admin', 'crm') THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' AND NEW.sponsor_id IS NOT DISTINCT FROM OLD.sponsor_id
    AND NEW.email IS NOT DISTINCT FROM OLD.email AND NEW.name IS NOT DISTINCT FROM OLD.name THEN RETURN NULL; END IF;
  target_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.sponsor_id ELSE NEW.sponsor_id END;
  UPDATE public.sponsors SET updated_at = now() WHERE id = target_id;
  IF TG_OP = 'UPDATE' AND OLD.sponsor_id IS DISTINCT FROM NEW.sponsor_id THEN
    UPDATE public.sponsors SET updated_at = now() WHERE id = OLD.sponsor_id;
  END IF;
  RETURN NULL;
END $$;

CREATE FUNCTION public.upsert_crm_sponsorship(
  p_external_id text, p_edition text, p_expected_version integer,
  p_sponsor_id uuid, p_name text, p_category_id integer, p_cancelled boolean, p_operation text,
  p_contacts jsonb DEFAULT NULL
) RETURNS TABLE(outcome text, sponsor_id uuid, version integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  s public.sponsors%ROWTYPE;
  contact jsonb;
  contacts_match boolean;
BEGIN
  IF p_operation NOT IN ('create', 'update', 'cancel') OR p_operation IS NULL THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid, NULL::integer; RETURN;
  END IF;
  IF p_external_id IS NULL OR length(btrim(p_external_id)) NOT BETWEEN 1 AND 255
    OR p_edition IS NULL OR p_edition !~ '^20[0-9]{2}$'
    OR p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 2 AND 255
    OR p_cancelled IS NULL OR NOT EXISTS (SELECT 1 FROM public.sponsor_categories c WHERE c.id = p_category_id)
    OR (p_contacts IS NOT NULL AND jsonb_typeof(p_contacts) <> 'array') THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::uuid, NULL::integer; RETURN;
  END IF;
  IF p_contacts IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(p_contacts) elem
      WHERE jsonb_typeof(elem) <> 'object'
        OR elem->>'email' IS NULL
        OR length(btrim(elem->>'email')) NOT BETWEEN 3 AND 255
        OR (elem ? 'name' AND elem->>'name' IS NOT NULL AND length(btrim(elem->>'name')) > 255)
    ) THEN
      RETURN QUERY SELECT 'invalid'::text, NULL::uuid, NULL::integer; RETURN;
    END IF;
    IF (SELECT count(*) FROM jsonb_array_elements(p_contacts)) <>
       (SELECT count(DISTINCT lower(btrim(elem->>'email'))) FROM jsonb_array_elements(p_contacts) elem) THEN
      RETURN QUERY SELECT 'invalid'::text, NULL::uuid, NULL::integer; RETURN;
    END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_edition || ':' || btrim(p_external_id), 0));
  SELECT * INTO s FROM public.sponsors WHERE edition = p_edition AND crm_external_id = btrim(p_external_id) FOR UPDATE;
  IF FOUND THEN
    IF p_sponsor_id IS NOT NULL AND p_sponsor_id <> s.id THEN
      RETURN QUERY SELECT 'conflict'::text, s.id, s.integration_version; RETURN;
    END IF;
    IF p_operation = 'create' THEN
      contacts_match := p_contacts IS NULL OR (
        NOT EXISTS (
          SELECT lower(btrim(elem->>'email')) AS email, COALESCE(NULLIF(btrim(elem->>'name'), ''), '') AS name
          FROM jsonb_array_elements(p_contacts) elem
          EXCEPT
          SELECT COALESCE(lower(btrim(su.email)), '') AS email, COALESCE(NULLIF(btrim(su.name), ''), '') AS name
          FROM public.sponsor_users su
          WHERE su.sponsor_id = s.id
        )
        AND NOT EXISTS (
          SELECT COALESCE(lower(btrim(su.email)), '') AS email, COALESCE(NULLIF(btrim(su.name), ''), '') AS name
          FROM public.sponsor_users su
          WHERE su.sponsor_id = s.id
          EXCEPT
          SELECT lower(btrim(elem->>'email')) AS email, COALESCE(NULLIF(btrim(elem->>'name'), ''), '') AS name
          FROM jsonb_array_elements(p_contacts) elem
        )
      );
      IF s.name = btrim(p_name) AND s.category_id = p_category_id AND (s.cancelled_at IS NOT NULL) = p_cancelled AND contacts_match THEN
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
    IF p_contacts IS NOT NULL THEN
      FOR contact IN SELECT value FROM jsonb_array_elements(p_contacts) LOOP
        INSERT INTO public.sponsor_users (sponsor_id, email, name, user_id)
        VALUES (
          s.id,
          lower(btrim(contact->>'email')),
          NULLIF(btrim(contact->>'name'), ''),
          (SELECT u.id FROM auth.users u WHERE lower(u.email) = lower(btrim(contact->>'email')) AND u.email_confirmed_at IS NOT NULL ORDER BY u.created_at LIMIT 1)
        );
      END LOOP;
      UPDATE public.sponsorship_audit SET snapshot = snapshot || jsonb_build_object('contact_count', jsonb_array_length(p_contacts))
        WHERE sponsorship_audit.sponsor_id = s.id AND sponsorship_audit.version = s.integration_version;
    END IF;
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
  IF p_contacts IS NOT NULL AND p_operation <> 'cancel' THEN
    DELETE FROM public.sponsor_users su
    WHERE su.sponsor_id = s.id
      AND (
        su.email IS NULL
        OR lower(btrim(su.email)) NOT IN (
          SELECT lower(btrim(elem->>'email'))
          FROM jsonb_array_elements(p_contacts) elem
        )
      );
    FOR contact IN SELECT value FROM jsonb_array_elements(p_contacts) LOOP
      UPDATE public.sponsor_users su
      SET email = lower(btrim(contact->>'email')),
          name = CASE WHEN contact ? 'name' THEN NULLIF(btrim(contact->>'name'), '') ELSE su.name END
      WHERE su.sponsor_id = s.id AND lower(su.email) = lower(btrim(contact->>'email'));
      IF NOT FOUND THEN
        INSERT INTO public.sponsor_users (sponsor_id, email, name, user_id)
        VALUES (
          s.id,
          lower(btrim(contact->>'email')),
          NULLIF(btrim(contact->>'name'), ''),
          (SELECT u.id FROM auth.users u WHERE lower(u.email) = lower(btrim(contact->>'email')) AND u.email_confirmed_at IS NOT NULL ORDER BY u.created_at LIMIT 1)
        );
      END IF;
    END LOOP;
    UPDATE public.sponsorship_audit SET snapshot = snapshot || jsonb_build_object('contact_count', jsonb_array_length(p_contacts))
      WHERE sponsorship_audit.sponsor_id = s.id AND sponsorship_audit.version = s.integration_version;
  END IF;
  RETURN QUERY SELECT 'updated'::text, s.id, s.integration_version;
END $$;
REVOKE ALL ON FUNCTION public.upsert_crm_sponsorship(text,text,integer,uuid,text,integer,boolean,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_crm_sponsorship(text,text,integer,uuid,text,integer,boolean,text,jsonb) TO service_role;
