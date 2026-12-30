DROP TRIGGER z_audit_sponsorship ON public.sponsors;

CREATE OR REPLACE FUNCTION private.audit_sponsorship() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.integration_version := OLD.integration_version + 1;
    NEW.updated_at := now();
    IF NEW.cancelled_at IS DISTINCT FROM OLD.cancelled_at THEN NEW.status := 'draft'; END IF;
  END IF;
  IF NEW.cancelled_at IS NOT NULL THEN NEW.status := 'draft'; END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER z_audit_sponsorship BEFORE INSERT OR UPDATE ON public.sponsors
  FOR EACH ROW EXECUTE FUNCTION private.audit_sponsorship();

CREATE FUNCTION private.record_sponsorship_audit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.sponsorship_audit(sponsor_id, version, actor_id, source, snapshot)
  VALUES (NEW.id, NEW.integration_version,
    NULLIF(current_setting('app.sponsorship_actor', true), '')::uuid,
    COALESCE(NULLIF(current_setting('app.sponsorship_source', true), ''), 'direct'),
    to_jsonb(NEW));
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION private.record_sponsorship_audit() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER record_sponsorship_audit AFTER INSERT OR UPDATE ON public.sponsors
  FOR EACH ROW EXECUTE FUNCTION private.record_sponsorship_audit();

CREATE OR REPLACE FUNCTION private.touch_sponsors_for_category() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.name IS DISTINCT FROM OLD.name THEN
    UPDATE public.sponsors SET updated_at = now() WHERE category_id = NEW.id;
  ELSIF NEW.max_job_offers IS DISTINCT FROM OLD.max_job_offers THEN
    UPDATE public.sponsors SET updated_at = now() WHERE category_id = NEW.id AND max_job_offers_override IS NULL;
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER touch_sponsors_for_category ON public.sponsor_categories;
CREATE TRIGGER touch_sponsors_for_category AFTER UPDATE OF name, max_job_offers ON public.sponsor_categories
  FOR EACH ROW EXECUTE FUNCTION private.touch_sponsors_for_category();
