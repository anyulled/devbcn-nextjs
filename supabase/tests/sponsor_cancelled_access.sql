BEGIN;
INSERT INTO auth.users (id,email,email_confirmed_at) VALUES ('30000000-0000-0000-0000-000000000001','cancelled@example.invalid',now());
INSERT INTO public.sponsors(id,name,edition,category_id,status,cancelled_at) VALUES ('30000000-0000-0000-0000-000000000002','Cancelled RLS','2027',2,'draft',now());
INSERT INTO public.sponsor_users(sponsor_id,user_id,email) VALUES ('30000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001','cancelled@example.invalid');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"30000000-0000-0000-0000-000000000001","role":"authenticated"}',true);
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM public.sponsor_users WHERE user_id = '30000000-0000-0000-0000-000000000001') OR EXISTS (SELECT 1 FROM public.sponsors WHERE id = '30000000-0000-0000-0000-000000000002') THEN RAISE EXCEPTION 'Cancelled contact retains access'; END IF;
 BEGIN
   INSERT INTO storage.objects(bucket_id,name) VALUES ('sponsor_logos','30000000-0000-0000-0000-000000000002/test.png');
   RAISE EXCEPTION 'Cancelled contact can upload';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
