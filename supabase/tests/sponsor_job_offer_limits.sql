BEGIN;

INSERT INTO auth.users (id, email)
VALUES ('11111111-1111-4111-8111-111111111111', 'quota-test@example.invalid');

INSERT INTO public.sponsor_categories (name, max_job_offers) VALUES ('Quota test category', 2);
INSERT INTO public.sponsors (id, name, edition, category_id, max_job_offers_override)
SELECT '22222222-2222-4222-8222-222222222222', 'Quota test sponsor', 'quota-test', id, 1
FROM public.sponsor_categories WHERE name = 'Quota test category';
INSERT INTO public.sponsor_users (sponsor_id, user_id)
VALUES ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111');

SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
SET LOCAL ROLE authenticated;

DO $$
BEGIN
  BEGIN
    UPDATE public.sponsors SET max_job_offers_override = 99
      WHERE id = '22222222-2222-4222-8222-222222222222';
    RAISE EXCEPTION 'Protected override was changed';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    UPDATE public.sponsors SET description = 'Unreviewed'
      WHERE id = '22222222-2222-4222-8222-222222222222';
    RAISE EXCEPTION 'Published profile was changed without review';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  UPDATE public.sponsors SET description = 'Reviewed', status = 'needs_review'
    WHERE id = '22222222-2222-4222-8222-222222222222';

  INSERT INTO public.job_offers (sponsor_id, title, text)
    VALUES ('22222222-2222-4222-8222-222222222222', 'First', 'Description');

  BEGIN
    INSERT INTO public.job_offers (sponsor_id, title, text)
      VALUES ('22222222-2222-4222-8222-222222222222', 'Second', 'Description');
    RAISE EXCEPTION 'Job offer limit was exceeded';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END;
$$;

ROLLBACK;
