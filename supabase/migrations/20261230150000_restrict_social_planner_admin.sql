CREATE OR REPLACE FUNCTION private.is_social_planner_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT COALESCE(
    (SELECT lower(auth.jwt() ->> 'email')) = 'anyul@devbcn.com'
    AND (SELECT private.is_global_admin((SELECT auth.uid()))),
    false
  );
$$;

REVOKE ALL ON FUNCTION private.is_social_planner_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_social_planner_admin() TO authenticated, service_role;

ALTER POLICY "Global admins manage social_planner_settings" ON public.social_planner_settings
  USING ((SELECT private.is_social_planner_admin()))
  WITH CHECK ((SELECT private.is_social_planner_admin()));

ALTER POLICY "Global admins manage social_channel_settings" ON public.social_channel_settings
  USING ((SELECT private.is_social_planner_admin()))
  WITH CHECK ((SELECT private.is_social_planner_admin()));

ALTER POLICY "Global admins manage social_media_assets" ON public.social_media_assets
  USING ((SELECT private.is_social_planner_admin()))
  WITH CHECK ((SELECT private.is_social_planner_admin()));

ALTER POLICY "Global admins manage social_campaign_slots" ON public.social_campaign_slots
  USING ((SELECT private.is_social_planner_admin()))
  WITH CHECK ((SELECT private.is_social_planner_admin()));

ALTER POLICY "Global admins manage social_posts" ON public.social_posts
  USING ((SELECT private.is_social_planner_admin()))
  WITH CHECK ((SELECT private.is_social_planner_admin()));

ALTER POLICY "Global admins manage social_style_examples" ON public.social_style_examples
  USING ((SELECT private.is_social_planner_admin()))
  WITH CHECK ((SELECT private.is_social_planner_admin()));

ALTER POLICY "Global admins manage social_llm_generation_logs" ON public.social_llm_generation_logs
  USING ((SELECT private.is_social_planner_admin()))
  WITH CHECK ((SELECT private.is_social_planner_admin()));

ALTER POLICY "Global admins manage social_sync_runs" ON public.social_sync_runs
  USING ((SELECT private.is_social_planner_admin()))
  WITH CHECK ((SELECT private.is_social_planner_admin()));

ALTER POLICY "Global admins can upload social media assets" ON storage.objects
  WITH CHECK (
    bucket_id = 'social_media_assets'
    AND (SELECT private.is_social_planner_admin())
  );

ALTER POLICY "Global admins can update social media assets" ON storage.objects
  USING (
    bucket_id = 'social_media_assets'
    AND (SELECT private.is_social_planner_admin())
  )
  WITH CHECK (
    bucket_id = 'social_media_assets'
    AND (SELECT private.is_social_planner_admin())
  );

ALTER POLICY "Global admins can delete social media assets" ON storage.objects
  USING (
    bucket_id = 'social_media_assets'
    AND (SELECT private.is_social_planner_admin())
  );
