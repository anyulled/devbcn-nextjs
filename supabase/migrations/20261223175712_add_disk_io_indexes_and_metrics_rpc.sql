CREATE INDEX IF NOT EXISTS sponsors_edition_status_idx
  ON public.sponsors (edition, status);
CREATE INDEX IF NOT EXISTS sponsors_category_id_idx
  ON public.sponsors (category_id);
CREATE INDEX IF NOT EXISTS sponsors_internal_owner_user_id_idx
  ON public.sponsors (internal_owner_user_id)
  WHERE internal_owner_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS job_offers_sponsor_id_created_at_idx
  ON public.job_offers (sponsor_id, created_at DESC);

CREATE INDEX IF NOT EXISTS sponsor_users_user_id_sponsor_id_idx
  ON public.sponsor_users (user_id, sponsor_id);

CREATE INDEX IF NOT EXISTS social_media_assets_edition_created_at_idx
  ON public.social_media_assets (edition, created_at DESC);
CREATE INDEX IF NOT EXISTS social_media_assets_active_lifecycle_idx
  ON public.social_media_assets (created_at ASC, id ASC)
  WHERE storage_status = 'active';
CREATE INDEX IF NOT EXISTS social_media_assets_pending_upload_idx
  ON public.social_media_assets (edition, id)
  WHERE storage_status = 'pending_upload';
CREATE INDEX IF NOT EXISTS social_media_assets_cards_idx
  ON public.social_media_assets (edition, asset_kind, id)
  WHERE asset_kind IN ('speaker_card', 'sponsor_card');

CREATE INDEX IF NOT EXISTS social_campaign_slots_edition_status_date_idx
  ON public.social_campaign_slots (edition, status, scheduled_date ASC, slot_index ASC);
CREATE INDEX IF NOT EXISTS social_campaign_slots_entity_triggers_idx
  ON public.social_campaign_slots (edition, trigger_type, id)
  WHERE trigger_type IN ('speaker', 'sponsor');
CREATE INDEX IF NOT EXISTS social_campaign_slots_media_asset_id_idx
  ON public.social_campaign_slots (media_asset_id)
  WHERE media_asset_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS social_campaign_slots_sync_run_id_idx
  ON public.social_campaign_slots (sync_run_id)
  WHERE sync_run_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS social_posts_approved_by_idx
  ON public.social_posts (approved_by)
  WHERE approved_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS social_llm_generation_logs_created_at_idx
  ON public.social_llm_generation_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS social_llm_generation_logs_campaign_slot_id_idx
  ON public.social_llm_generation_logs (campaign_slot_id)
  WHERE campaign_slot_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS social_llm_generation_logs_media_asset_id_idx
  ON public.social_llm_generation_logs (media_asset_id)
  WHERE media_asset_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS social_llm_generation_logs_superseded_by_log_id_idx
  ON public.social_llm_generation_logs (superseded_by_log_id)
  WHERE superseded_by_log_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS social_sync_runs_edition_started_at_idx
  ON public.social_sync_runs (edition, started_at DESC);
CREATE INDEX IF NOT EXISTS social_sync_runs_triggered_by_idx
  ON public.social_sync_runs (triggered_by)
  WHERE triggered_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS social_style_examples_created_at_idx
  ON public.social_style_examples (created_at DESC);

CREATE OR REPLACE FUNCTION public.get_social_provider_metrics()
RETURNS TABLE (
  provider text,
  model text,
  task_type text,
  drafts_generated integer,
  unedited_approval_rate double precision,
  edited_approval_rate double precision,
  regeneration_rate double precision,
  discard_rate double precision,
  avg_latency_ms integer,
  total_tokens bigint,
  total_cost_usd double precision
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NOT (current_user IN ('postgres', 'service_role') OR COALESCE(private.is_global_admin((SELECT auth.uid())), false)) THEN
    RAISE EXCEPTION 'Global administrator access required';
  END IF;

  RETURN QUERY
  WITH recent_logs AS (
    SELECT
      l.task_type,
      l.provider,
      l.model,
      l.status,
      l.latency_ms,
      l.total_tokens,
      l.estimated_cost_usd,
      l.superseded_by_log_id
    FROM public.social_llm_generation_logs l
    ORDER BY l.created_at DESC
    LIMIT 2000
  ),
  log_buckets AS (
    SELECT
      rl.task_type,
      rl.provider,
      rl.model,
      COUNT(*) FILTER (WHERE rl.status = 'success')::integer AS drafts_generated,
      COUNT(*) FILTER (WHERE rl.status = 'success' AND rl.task_type = 'copy' AND rl.superseded_by_log_id IS NOT NULL)::integer AS superseded_copy_logs,
      COALESCE(ROUND(AVG(rl.latency_ms))::integer, 0) AS avg_latency_ms,
      COALESCE(SUM(COALESCE(rl.total_tokens, 0))::bigint, 0) AS total_tokens,
      ROUND(COALESCE(SUM(COALESCE(rl.estimated_cost_usd, 0)), 0), 6)::double precision AS total_cost_usd
    FROM recent_logs rl
    GROUP BY rl.task_type, rl.provider, rl.model
  ),
  recent_posts AS (
    SELECT
      p.status,
      p.was_edited,
      p.generation_provider,
      p.generation_model
    FROM public.social_posts p
    WHERE p.status IN ('scheduled', 'discarded')
    LIMIT 2000
  ),
  outcome_buckets AS (
    SELECT
      'copy'::text AS task_type,
      rp.generation_provider AS provider,
      rp.generation_model AS model,
      COUNT(*) FILTER (WHERE rp.status = 'scheduled' AND NOT rp.was_edited)::integer AS approved_unedited,
      COUNT(*) FILTER (WHERE rp.status = 'scheduled' AND rp.was_edited)::integer AS approved_edited,
      COUNT(*) FILTER (WHERE rp.status = 'discarded')::integer AS discarded
    FROM recent_posts rp
    GROUP BY rp.generation_provider, rp.generation_model
  ),
  combined AS (
    SELECT
      COALESCE(lb.task_type, ob.task_type) AS task_type,
      COALESCE(lb.provider, ob.provider) AS provider,
      COALESCE(lb.model, ob.model) AS model,
      COALESCE(lb.drafts_generated, 0) AS drafts_generated,
      COALESCE(lb.superseded_copy_logs, 0) AS superseded_copy_logs,
      COALESCE(lb.avg_latency_ms, 0) AS avg_latency_ms,
      COALESCE(lb.total_tokens, 0::bigint) AS total_tokens,
      COALESCE(lb.total_cost_usd, 0::double precision) AS total_cost_usd,
      COALESCE(ob.approved_unedited, 0) AS approved_unedited,
      COALESCE(ob.approved_edited, 0) AS approved_edited,
      COALESCE(ob.discarded, 0) AS discarded
    FROM log_buckets lb
    FULL OUTER JOIN outcome_buckets ob
      ON lb.task_type = ob.task_type
     AND lb.provider = ob.provider
     AND lb.model = ob.model
  )
  SELECT
    c.provider,
    c.model,
    c.task_type,
    c.drafts_generated,
    CASE
      WHEN c.task_type = 'copy' AND (c.approved_unedited + c.approved_edited + c.discarded) > 0
      THEN c.approved_unedited::double precision / (c.approved_unedited + c.approved_edited + c.discarded)
      ELSE 0::double precision
    END AS unedited_approval_rate,
    CASE
      WHEN c.task_type = 'copy' AND (c.approved_unedited + c.approved_edited + c.discarded) > 0
      THEN c.approved_edited::double precision / (c.approved_unedited + c.approved_edited + c.discarded)
      ELSE 0::double precision
    END AS edited_approval_rate,
    CASE
      WHEN c.task_type = 'copy' AND c.drafts_generated > 0
      THEN c.superseded_copy_logs::double precision / c.drafts_generated
      ELSE 0::double precision
    END AS regeneration_rate,
    CASE
      WHEN c.task_type = 'copy' AND (c.approved_unedited + c.approved_edited + c.discarded) > 0
      THEN c.discarded::double precision / (c.approved_unedited + c.approved_edited + c.discarded)
      ELSE 0::double precision
    END AS discard_rate,
    c.avg_latency_ms,
    c.total_tokens,
    c.total_cost_usd
  FROM combined c
  ORDER BY c.task_type, c.provider, c.model;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_social_provider_metrics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_social_provider_metrics() TO authenticated, service_role;
