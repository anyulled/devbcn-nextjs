BEGIN;
SET LOCAL ROLE service_role;
DO $$
DECLARE created record; retry record; changed record;
BEGIN
  SELECT * INTO created FROM public.upsert_crm_sponsorship('crm-1', '2027', NULL, NULL, 'CRM fixture', 2, false, 'create');
  SELECT * INTO retry FROM public.upsert_crm_sponsorship('crm-1', '2027', NULL, NULL, 'CRM fixture', 2, false, 'create');
  IF created.outcome <> 'created' OR retry.outcome <> 'confirmed' OR created.sponsor_id <> retry.sponsor_id THEN RAISE EXCEPTION 'Create retry failed'; END IF;
  IF (SELECT outcome FROM public.upsert_crm_sponsorship('crm-1', '2027', 9, created.sponsor_id, 'CRM fixture', 2, true, 'cancel')) <> 'conflict' THEN RAISE EXCEPTION 'Stale update accepted'; END IF;
  UPDATE public.sponsors SET status = 'published' WHERE id = created.sponsor_id;
  SELECT * INTO changed FROM public.upsert_crm_sponsorship('crm-1', '2027', 2, created.sponsor_id, 'CRM fixture', 2, true, 'cancel');
  IF changed.outcome <> 'updated' OR changed.version <> 3 OR (SELECT status FROM public.sponsors WHERE id = created.sponsor_id) <> 'draft' THEN RAISE EXCEPTION 'Cancellation failed'; END IF;
  IF (SELECT count(*) FROM public.sponsorship_audit WHERE sponsor_id = created.sponsor_id) <> 3 THEN RAISE EXCEPTION 'Audit missing'; END IF;
  INSERT INTO public.job_offers (sponsor_id, title) VALUES (created.sponsor_id, 'Cancelled offer');
END $$;
SET LOCAL ROLE anon;
DO $$ BEGIN
 IF EXISTS (SELECT FROM public.sponsors WHERE name = 'CRM fixture') OR EXISTS (SELECT FROM public.job_offers WHERE title = 'Cancelled offer') THEN RAISE EXCEPTION 'Cancelled sponsorship visible'; END IF;
 IF has_function_privilege('anon', 'public.upsert_crm_sponsorship(text,text,integer,uuid,text,integer,boolean,text)', 'EXECUTE') THEN RAISE EXCEPTION 'RPC exposed'; END IF;
END $$;
ROLLBACK;
