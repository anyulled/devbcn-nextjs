ALTER TABLE public.sponsors
  ADD COLUMN max_job_offers_override integer
  CHECK (max_job_offers_override >= 0);

CREATE OR REPLACE FUNCTION private.guard_sponsor_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('postgres', 'supabase_admin', 'service_role')
     OR private.is_global_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  IF (to_jsonb(NEW) - ARRAY['website', 'logo_url', 'description', 'twitter', 'linkedin', 'bluesky', 'instagram', 'updated_at', 'status'])
     IS DISTINCT FROM
     (to_jsonb(OLD) - ARRAY['website', 'logo_url', 'description', 'twitter', 'linkedin', 'bluesky', 'instagram', 'updated_at', 'status'])
     OR (NEW.status IS DISTINCT FROM OLD.status AND NOT (OLD.status = 'published' AND NEW.status = 'needs_review'))
     OR (OLD.status = 'published' AND NEW.status = 'published' AND
         (to_jsonb(NEW) - ARRAY['updated_at', 'status']) IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['updated_at', 'status'])) THEN
    RAISE EXCEPTION 'Sponsor contacts cannot change protected fields or publish profile changes' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.guard_sponsor_profile_fields() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_sponsor_profile_fields
  BEFORE UPDATE ON public.sponsors
  FOR EACH ROW EXECUTE FUNCTION private.guard_sponsor_profile_fields();

CREATE OR REPLACE FUNCTION private.enforce_sponsor_job_offer_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  offer_limit integer;
  offer_count bigint;
  sponsor_category integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.sponsor_id IS NOT DISTINCT FROM OLD.sponsor_id THEN
      RETURN NEW;
    END IF;
  END IF;

  IF NEW.sponsor_id IS NULL THEN
    RAISE EXCEPTION 'A sponsor is required for a job offer' USING ERRCODE = '23514';
  END IF;

  SELECT s.max_job_offers_override, s.category_id
    INTO offer_limit, sponsor_category
    FROM public.sponsors s
    WHERE s.id = NEW.sponsor_id
    FOR NO KEY UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sponsor not found' USING ERRCODE = '23503';
  END IF;

  IF offer_limit IS NULL THEN
    SELECT c.max_job_offers INTO offer_limit
      FROM public.sponsor_categories c WHERE c.id = sponsor_category;
  END IF;
  offer_limit := COALESCE(offer_limit, 0);

  -- The sponsor row lock serializes inserts for the same sponsor.
  SELECT count(*) INTO offer_count FROM public.job_offers WHERE sponsor_id = NEW.sponsor_id;
  IF offer_count >= offer_limit THEN
    RAISE EXCEPTION 'Job offer limit reached' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.enforce_sponsor_job_offer_limit() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER enforce_sponsor_job_offer_limit
  BEFORE INSERT OR UPDATE OF sponsor_id ON public.job_offers
  FOR EACH ROW EXECUTE FUNCTION private.enforce_sponsor_job_offer_limit();
