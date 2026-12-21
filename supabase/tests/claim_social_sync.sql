BEGIN;
DO $$
DECLARE
  first_run uuid;
  second_run uuid;
  kept_slot uuid;
BEGIN
  SELECT run_id INTO first_run FROM public.claim_social_sync('test-sync', 'cron', NULL) WHERE created;
  ASSERT first_run IS NOT NULL;
  ASSERT EXISTS (SELECT 1 FROM public.claim_social_sync('test-sync', 'manual', NULL) WHERE NOT created AND run_id = first_run);

  INSERT INTO public.social_campaign_slots (edition, trigger_type, post_category, trigger_key, scheduled_date, slot_index, sync_run_id)
  SELECT 'test-sync', 'general', 'general', 'slot-' || i, current_date, i, first_run FROM generate_series(1,2) i;
  SELECT id INTO kept_slot FROM public.social_campaign_slots WHERE sync_run_id = first_run AND slot_index = 1;
  INSERT INTO public.social_posts (campaign_slot_id, network, generated_content, content, generation_provider, generation_model, due_at)
    VALUES (kept_slot, 'twitter', 'draft', 'edited', 'fallback', 'test', now());

  UPDATE public.social_campaign_slots SET updated_at = now() + interval '1 second' WHERE sync_run_id = first_run AND slot_index = 2;
  UPDATE public.social_sync_runs SET started_at = now() - interval '16 minutes' WHERE id = first_run;
  SELECT run_id INTO second_run FROM public.claim_social_sync('test-sync', 'manual', NULL) WHERE created;
  ASSERT second_run IS NOT NULL AND second_run <> first_run;
  ASSERT (SELECT status FROM public.social_sync_runs WHERE id = first_run) = 'failed';
  ASSERT (SELECT count(*) FROM public.social_campaign_slots WHERE sync_run_id = first_run) = 1;
  ASSERT EXISTS (SELECT 1 FROM public.social_posts WHERE campaign_slot_id = kept_slot AND content = 'edited');
  BEGIN
    INSERT INTO public.social_posts (campaign_slot_id, network, generated_content, content, generation_provider, generation_model, due_at)
      VALUES (kept_slot, 'linkedin', 'stale', 'stale', 'fallback', 'test', now());
    ASSERT false, 'Stale worker inserted a draft';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM = 'Social sync no longer owns this reservation';
  END;
  ASSERT NOT has_function_privilege('authenticated', 'public.claim_social_sync(text,text,uuid)', 'execute');
END;
$$;
ROLLBACK;
