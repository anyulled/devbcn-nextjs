ALTER POLICY "Sponsors are viewable by everyone" ON public.sponsors
  USING (status IN ('published', 'needs_review'));

CREATE POLICY "Assigned contacts and admins can read sponsor drafts" ON public.sponsors
  FOR SELECT TO authenticated
  USING (
    (SELECT private.is_global_admin((SELECT auth.uid())))
    OR EXISTS (
      SELECT 1 FROM public.sponsor_users su
      WHERE su.sponsor_id = sponsors.id AND su.user_id = (SELECT auth.uid())
    )
  );

ALTER POLICY "Job offers are viewable by everyone" ON public.job_offers
  USING (EXISTS (SELECT 1 FROM public.sponsors s WHERE s.id = job_offers.sponsor_id));

-- Public sponsor profiles exclude negotiated terms and internal ownership.
REVOKE SELECT ON public.sponsors FROM anon, authenticated;
GRANT SELECT (id, edition, category_id, name, website, logo_url, description,
  twitter, linkedin, bluesky, instagram, created_at, updated_at, status)
  ON public.sponsors TO anon, authenticated;
