CREATE OR REPLACE FUNCTION public.swap_social_slot_media(p_slot_id uuid, p_media_asset_id uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  locked_slot_id uuid;
BEGIN
  IF NOT public.is_global_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Global administrator access required';
  END IF;

  SELECT id INTO locked_slot_id
  FROM public.social_campaign_slots
  WHERE id = p_slot_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Campaign slot not found';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.social_posts
    WHERE campaign_slot_id = p_slot_id
      AND status IN ('scheduling', 'scheduled', 'needs_reconciliation')
  ) THEN
    RAISE EXCEPTION 'Cannot change media after a channel post is scheduled, dispatching, or needs reconciliation';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.social_media_assets
    WHERE id = p_media_asset_id AND curation_status = 'approved' AND storage_status = 'active'
  ) THEN
    RAISE EXCEPTION 'Replacement image must be approved and active in Supabase Storage';
  END IF;

  UPDATE public.social_campaign_slots
  SET media_asset_id = p_media_asset_id, updated_at = now()
  WHERE id = p_slot_id AND status <> 'discarded';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cannot change media for a discarded slot';
  END IF;
  RETURN p_media_asset_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_social_post_for_scheduling(
  p_post_id uuid,
  p_attempt_id uuid,
  p_expected_media_asset_id uuid,
  p_final_content text,
  p_was_edited boolean,
  p_due_at timestamptz,
  p_channel_id text,
  p_tag_id text,
  p_now timestamptz,
  p_stale_cutoff timestamptz
)
RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  parent_slot_id uuid;
  current_media_asset_id uuid;
BEGIN
  IF NOT public.is_global_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Global administrator access required';
  END IF;

  SELECT campaign_slot_id INTO parent_slot_id FROM public.social_posts WHERE id = p_post_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Post not found';
  END IF;

  SELECT media_asset_id INTO current_media_asset_id
  FROM public.social_campaign_slots
  WHERE id = parent_slot_id
  FOR UPDATE;
  IF current_media_asset_id IS DISTINCT FROM p_expected_media_asset_id THEN
    RAISE EXCEPTION 'Slot image changed during approval; refresh and review the post again';
  END IF;

  UPDATE public.social_posts
  SET status = 'scheduling', scheduling_attempt_id = p_attempt_id, scheduling_started_at = p_now,
      last_error = NULL, content = p_final_content, was_edited = p_was_edited,
      due_at = p_due_at, buffer_channel_id = p_channel_id, buffer_tag_id = p_tag_id
  WHERE id = p_post_id AND buffer_post_id IS NULL
    AND (status IN ('pending_review', 'failed') OR (status = 'scheduling' AND scheduling_started_at < p_stale_cutoff));
  RETURN FOUND;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.swap_social_slot_media(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.claim_social_post_for_scheduling(uuid, uuid, uuid, text, boolean, timestamptz, text, text, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.swap_social_slot_media(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.claim_social_post_for_scheduling(uuid, uuid, uuid, text, boolean, timestamptz, text, text, timestamptz, timestamptz) TO authenticated, service_role;
