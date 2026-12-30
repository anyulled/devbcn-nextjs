BEGIN;
INSERT INTO auth.users (id, email) VALUES ('8c52edae-5955-4af6-824a-178c1cc38db8', 'admin@example.invalid');
INSERT INTO public.user_roles (user_id, role) VALUES ('8c52edae-5955-4af6-824a-178c1cc38db8', 'global_admin');
INSERT INTO public.sponsors (id, name, edition, category_id, status, max_job_offers_override)
  VALUES ('8c52edae-5955-4af6-824a-178c1cc38db9', 'Private draft test', '2027', 2, 'draft', 1);
INSERT INTO public.sponsor_users (sponsor_id, email) VALUES ('8c52edae-5955-4af6-824a-178c1cc38db9', 'private@example.invalid');
INSERT INTO public.job_offers (sponsor_id, title) VALUES ('8c52edae-5955-4af6-824a-178c1cc38db9', 'Private draft job');

SET LOCAL ROLE anon;
DO $$
BEGIN
  IF EXISTS (SELECT FROM public.sponsors WHERE name = 'Private draft test')
    OR EXISTS (SELECT FROM public.job_offers WHERE title = 'Private draft job')
    OR EXISTS (SELECT FROM public.sponsor_users WHERE email = 'private@example.invalid') THEN
    RAISE EXCEPTION 'Anonymous access to private data';
  END IF;
  IF has_column_privilege('anon', 'public.sponsors', 'max_job_offers_override', 'SELECT')
    OR has_column_privilege('authenticated', 'public.sponsors', 'internal_owner_user_id', 'SELECT')
    OR has_column_privilege('authenticated', 'public.sponsors', 'crm_external_id', 'SELECT')
    OR has_table_privilege('authenticated','public.sponsorship_audit','SELECT')
    OR has_function_privilege('authenticated', 'public.upsert_crm_sponsorship(text,text,integer,uuid,text,integer,boolean,text)', 'EXECUTE')
    OR has_function_privilege('authenticated', 'public.admin_save_sponsorship(uuid,integer,jsonb,jsonb,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Private data or management functions exposed';
  END IF;
END;
$$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"8c52edae-5955-4af6-824a-178c1cc38db8","email":"admin@example.invalid"}', true);
DO $$
BEGIN
  IF private.is_social_planner_admin() OR NOT EXISTS (SELECT FROM public.sponsors WHERE name = 'Private draft test') THEN
    RAISE EXCEPTION 'Incorrect admin access';
  END IF;
  PERFORM set_config('request.jwt.claims', '{"sub":"8c52edae-5955-4af6-824a-178c1cc38db8","email":"anyul@devbcn.com"}', true);
  IF NOT private.is_social_planner_admin() THEN
    RAISE EXCEPTION 'Planner owner was denied';
  END IF;
END;
$$;
ROLLBACK;
