BEGIN;
INSERT INTO auth.users (id, email, email_confirmed_at) VALUES
 ('10000000-0000-0000-0000-000000000001', 'admin@example.invalid', now()),
 ('10000000-0000-0000-0000-000000000002', 'contact@example.invalid', now());
INSERT INTO public.user_roles(user_id, role) VALUES ('10000000-0000-0000-0000-000000000001', 'global_admin');
SET LOCAL ROLE service_role;
DO $$
DECLARE created record; updated record; fields jsonb := '{"name":"Admin fixture","edition":"2027","category_id":2,"status":"published","cancelled":true}';
BEGIN
 SELECT * INTO created FROM public.admin_save_sponsorship('20000000-0000-0000-0000-000000000001', NULL, fields, '[{"email":"contact@example.invalid","name":"Contact"}]', '10000000-0000-0000-0000-000000000001');
 IF created.outcome <> 'created' OR created.sponsor_id <> '20000000-0000-0000-0000-000000000001'::uuid OR created.version <> 1 THEN RAISE EXCEPTION 'Admin creation failed'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.sponsor_users WHERE sponsor_id = created.sponsor_id AND user_id = '10000000-0000-0000-0000-000000000002') THEN RAISE EXCEPTION 'Contact association failed'; END IF;
 SELECT * INTO updated FROM public.admin_save_sponsorship(created.sponsor_id, created.version, fields - 'cancelled', '[]', '10000000-0000-0000-0000-000000000001');
 IF updated.outcome <> 'updated' OR updated.version <> 2 OR (SELECT cancelled_at FROM public.sponsors WHERE id = created.sponsor_id) IS NULL THEN RAISE EXCEPTION 'Admin update failed'; END IF;
 IF (SELECT outcome FROM public.admin_save_sponsorship(created.sponsor_id, 1, fields, '[]', '10000000-0000-0000-0000-000000000001')) <> 'conflict' THEN RAISE EXCEPTION 'Stale admin update accepted'; END IF;
 IF EXISTS (SELECT 1 FROM public.sponsorship_audit WHERE snapshot::text LIKE '%contact@example.invalid%') THEN RAISE EXCEPTION 'Audit includes contact data'; END IF;
END $$;
ROLLBACK;
