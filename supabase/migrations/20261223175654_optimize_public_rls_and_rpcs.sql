CREATE OR REPLACE FUNCTION public.swap_social_slot_media(p_slot_id uuid, p_media_asset_id uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  locked_slot_id uuid;
BEGIN
  IF NOT private.is_global_admin((SELECT auth.uid())) THEN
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
  IF NOT private.is_global_admin((SELECT auth.uid())) THEN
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

REVOKE ALL ON FUNCTION public.is_global_admin(uuid) FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.is_global_admin(user_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = user_uid AND role = 'global_admin'
  );
$$;

ALTER POLICY "Categories are viewable by everyone" ON public.sponsor_categories
  TO anon, authenticated USING (true);
ALTER POLICY "Categories are insertable by admins" ON public.sponsor_categories
  TO authenticated WITH CHECK ((SELECT private.is_global_admin((SELECT auth.uid()))));
ALTER POLICY "Categories are updatable by admins" ON public.sponsor_categories
  TO authenticated
  USING ((SELECT private.is_global_admin((SELECT auth.uid()))))
  WITH CHECK ((SELECT private.is_global_admin((SELECT auth.uid()))));
ALTER POLICY "Categories are deletable by admins" ON public.sponsor_categories
  TO authenticated USING ((SELECT private.is_global_admin((SELECT auth.uid()))));

ALTER POLICY "Sponsors are viewable by everyone" ON public.sponsors
  TO anon, authenticated USING (true);
ALTER POLICY "Sponsors are insertable by admins" ON public.sponsors
  TO authenticated WITH CHECK ((SELECT private.is_global_admin((SELECT auth.uid()))));
ALTER POLICY "Sponsors are deletable by admins" ON public.sponsors
  TO authenticated USING ((SELECT private.is_global_admin((SELECT auth.uid()))));
ALTER POLICY "Sponsors are updatable by admins or assigned contacts" ON public.sponsors
  TO authenticated
  USING (
    (SELECT private.is_global_admin((SELECT auth.uid()))) OR
    EXISTS (
      SELECT 1 FROM public.sponsor_users
      WHERE sponsor_users.sponsor_id = sponsors.id
        AND sponsor_users.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    (SELECT private.is_global_admin((SELECT auth.uid()))) OR
    EXISTS (
      SELECT 1 FROM public.sponsor_users
      WHERE sponsor_users.sponsor_id = sponsors.id
        AND sponsor_users.user_id = (SELECT auth.uid())
    )
  );

ALTER POLICY "Users can see their own role" ON public.user_roles
  TO authenticated
  USING ((SELECT auth.uid()) = user_id OR (SELECT private.is_global_admin((SELECT auth.uid()))));
ALTER POLICY "Admins can manage user_roles" ON public.user_roles
  TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Admins can insert user_roles" ON public.user_roles
  FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_global_admin((SELECT auth.uid()))));
CREATE POLICY "Admins can update user_roles" ON public.user_roles
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_global_admin((SELECT auth.uid()))))
  WITH CHECK ((SELECT private.is_global_admin((SELECT auth.uid()))));
CREATE POLICY "Admins can delete user_roles" ON public.user_roles
  FOR DELETE TO authenticated USING ((SELECT private.is_global_admin((SELECT auth.uid()))));

ALTER POLICY "Admins can view sponsor users" ON public.sponsor_users
  TO service_role USING (true);
ALTER POLICY "Users can see their own sponsor assignments" ON public.sponsor_users
  TO authenticated
  USING ((SELECT auth.uid()) = user_id OR (SELECT private.is_global_admin((SELECT auth.uid()))));
ALTER POLICY "Admins can insert sponsor users" ON public.sponsor_users
  TO authenticated WITH CHECK ((SELECT private.is_global_admin((SELECT auth.uid()))));
ALTER POLICY "Admins can update sponsor users" ON public.sponsor_users
  TO authenticated
  USING ((SELECT private.is_global_admin((SELECT auth.uid()))))
  WITH CHECK ((SELECT private.is_global_admin((SELECT auth.uid()))));
ALTER POLICY "Admins can delete sponsor users" ON public.sponsor_users
  TO authenticated USING ((SELECT private.is_global_admin((SELECT auth.uid()))));

ALTER POLICY "Job offers are viewable by everyone" ON public.job_offers
  TO anon, authenticated USING (true);
ALTER POLICY "Admins can do everything on job_offers" ON public.job_offers
  TO service_role USING (true) WITH CHECK (true);
ALTER POLICY "Contacts can insert job_offers for their sponsor" ON public.job_offers
  TO authenticated
  WITH CHECK (
    (SELECT private.is_global_admin((SELECT auth.uid()))) OR
    EXISTS (
      SELECT 1 FROM public.sponsor_users
      WHERE sponsor_users.sponsor_id = job_offers.sponsor_id
        AND sponsor_users.user_id = (SELECT auth.uid())
    )
  );
ALTER POLICY "Contacts can update their sponsor's job_offers" ON public.job_offers
  TO authenticated
  USING (
    (SELECT private.is_global_admin((SELECT auth.uid()))) OR
    EXISTS (
      SELECT 1 FROM public.sponsor_users
      WHERE sponsor_users.sponsor_id = job_offers.sponsor_id
        AND sponsor_users.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    (SELECT private.is_global_admin((SELECT auth.uid()))) OR
    EXISTS (
      SELECT 1 FROM public.sponsor_users
      WHERE sponsor_users.sponsor_id = job_offers.sponsor_id
        AND sponsor_users.user_id = (SELECT auth.uid())
    )
  );
ALTER POLICY "Contacts can delete their sponsor's job_offers" ON public.job_offers
  TO authenticated
  USING (
    (SELECT private.is_global_admin((SELECT auth.uid()))) OR
    EXISTS (
      SELECT 1 FROM public.sponsor_users
      WHERE sponsor_users.sponsor_id = job_offers.sponsor_id
        AND sponsor_users.user_id = (SELECT auth.uid())
    )
  );

ALTER POLICY "Global admins manage social_planner_settings" ON public.social_planner_settings
  TO authenticated
  USING ((SELECT private.is_global_admin((SELECT auth.uid()))))
  WITH CHECK ((SELECT private.is_global_admin((SELECT auth.uid()))));
ALTER POLICY "Global admins manage social_channel_settings" ON public.social_channel_settings
  TO authenticated
  USING ((SELECT private.is_global_admin((SELECT auth.uid()))))
  WITH CHECK ((SELECT private.is_global_admin((SELECT auth.uid()))));
ALTER POLICY "Global admins manage social_media_assets" ON public.social_media_assets
  TO authenticated
  USING ((SELECT private.is_global_admin((SELECT auth.uid()))))
  WITH CHECK ((SELECT private.is_global_admin((SELECT auth.uid()))));
ALTER POLICY "Global admins manage social_campaign_slots" ON public.social_campaign_slots
  TO authenticated
  USING ((SELECT private.is_global_admin((SELECT auth.uid()))))
  WITH CHECK ((SELECT private.is_global_admin((SELECT auth.uid()))));
ALTER POLICY "Global admins manage social_posts" ON public.social_posts
  TO authenticated
  USING ((SELECT private.is_global_admin((SELECT auth.uid()))))
  WITH CHECK ((SELECT private.is_global_admin((SELECT auth.uid()))));
ALTER POLICY "Global admins manage social_style_examples" ON public.social_style_examples
  TO authenticated
  USING ((SELECT private.is_global_admin((SELECT auth.uid()))))
  WITH CHECK ((SELECT private.is_global_admin((SELECT auth.uid()))));
ALTER POLICY "Global admins manage social_llm_generation_logs" ON public.social_llm_generation_logs
  TO authenticated
  USING ((SELECT private.is_global_admin((SELECT auth.uid()))))
  WITH CHECK ((SELECT private.is_global_admin((SELECT auth.uid()))));
ALTER POLICY "Global admins manage social_sync_runs" ON public.social_sync_runs
  TO authenticated
  USING ((SELECT private.is_global_admin((SELECT auth.uid()))))
  WITH CHECK ((SELECT private.is_global_admin((SELECT auth.uid()))));
