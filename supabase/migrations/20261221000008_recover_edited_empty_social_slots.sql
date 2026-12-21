CREATE OR REPLACE FUNCTION public.claim_social_sync(p_edition text, p_source text, p_user_id uuid)
RETURNS TABLE(run_id uuid, created boolean)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  worker_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('social-sync:' || p_edition, 0));
  UPDATE public.social_sync_runs
    SET status = 'failed', finished_at = now(), error_message = 'Worker timed out before completing sync'
    WHERE edition = p_edition AND status = 'running' AND started_at < now() - interval '15 minutes';

  SELECT id INTO worker_id FROM public.social_sync_runs WHERE edition = p_edition AND status = 'running';
  IF FOUND THEN
    RETURN QUERY SELECT worker_id, false;
    RETURN;
  END IF;

  -- Interrupted generation can leave an empty reservation. Never release a draft with posts.
  DELETE FROM public.social_campaign_slots s USING public.social_sync_runs r
    WHERE s.sync_run_id = r.id AND r.status = 'failed' AND r.edition = p_edition AND s.edition = p_edition
      AND s.status = 'pending_review' AND s.announced_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM public.social_posts p WHERE p.campaign_slot_id = s.id);

  INSERT INTO public.social_sync_runs (edition, trigger_source, triggered_by)
    VALUES (p_edition, p_source, p_user_id) RETURNING id INTO worker_id;
  RETURN QUERY SELECT worker_id, true;
END;
$$;
