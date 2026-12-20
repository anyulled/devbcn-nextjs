ALTER TABLE public.social_campaign_slots
  ADD COLUMN sync_run_id uuid REFERENCES public.social_sync_runs(id) ON DELETE SET NULL;

-- Keep the newest worker if two requests raced before this migration.
WITH ranked AS (
  SELECT id, row_number() OVER (PARTITION BY edition ORDER BY started_at DESC, id DESC) AS position
  FROM public.social_sync_runs WHERE status = 'running'
)
UPDATE public.social_sync_runs SET status = 'failed', finished_at = now(), error_message = 'Superseded duplicate sync'
WHERE id IN (SELECT id FROM ranked WHERE position > 1);

CREATE UNIQUE INDEX social_sync_one_running_per_edition
  ON public.social_sync_runs (edition) WHERE status = 'running';

CREATE FUNCTION public.claim_social_sync(p_edition text, p_source text, p_user_id uuid)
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
      AND s.status = 'pending_review' AND s.announced_at IS NULL AND s.updated_at = s.created_at
      AND NOT EXISTS (SELECT 1 FROM public.social_posts p WHERE p.campaign_slot_id = s.id);

  INSERT INTO public.social_sync_runs (edition, trigger_source, triggered_by)
    VALUES (p_edition, p_source, p_user_id) RETURNING id INTO worker_id;
  RETURN QUERY SELECT worker_id, true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.claim_social_sync(text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_social_sync(text, text, uuid) TO service_role;

-- Serialize new reservations and draft inserts against takeover of their worker.
CREATE FUNCTION public.check_social_sync_owner() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  owner_id uuid;
  owner_edition text;
BEGIN
  IF TG_TABLE_NAME = 'social_campaign_slots' THEN
    owner_id := NEW.sync_run_id;
    owner_edition := NEW.edition;
  ELSE
    SELECT sync_run_id, edition INTO owner_id, owner_edition
      FROM public.social_campaign_slots WHERE id = NEW.campaign_slot_id;
  END IF;
  IF owner_id IS NOT NULL THEN
    PERFORM 1 FROM public.social_sync_runs
      WHERE id = owner_id AND edition = owner_edition AND status = 'running' FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Social sync no longer owns this reservation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER social_sync_guard_reservation BEFORE INSERT ON public.social_campaign_slots
  FOR EACH ROW EXECUTE FUNCTION public.check_social_sync_owner();
CREATE TRIGGER social_sync_guard_draft BEFORE INSERT ON public.social_posts
  FOR EACH ROW EXECUTE FUNCTION public.check_social_sync_owner();
