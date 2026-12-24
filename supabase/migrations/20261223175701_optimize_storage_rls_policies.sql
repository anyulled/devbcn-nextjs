ALTER POLICY "Admins or sponsor contacts can upload logos" ON storage.objects
  TO authenticated
  WITH CHECK (
    bucket_id = 'sponsor_logos'
    AND (
      (SELECT private.is_global_admin((SELECT auth.uid())))
      OR (
        split_part(storage.objects.name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
        AND EXISTS (
          SELECT 1
          FROM public.sponsor_users
          WHERE sponsor_users.sponsor_id::text = split_part(storage.objects.name, '/', 1)
            AND sponsor_users.user_id = (SELECT auth.uid())
        )
      )
    )
  );

ALTER POLICY "Admins or sponsor contacts can update logos" ON storage.objects
  TO authenticated
  USING (
    bucket_id = 'sponsor_logos'
    AND (
      (SELECT private.is_global_admin((SELECT auth.uid())))
      OR (
        split_part(storage.objects.name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
        AND EXISTS (
          SELECT 1
          FROM public.sponsor_users
          WHERE sponsor_users.sponsor_id::text = split_part(storage.objects.name, '/', 1)
            AND sponsor_users.user_id = (SELECT auth.uid())
        )
      )
    )
  )
  WITH CHECK (
    bucket_id = 'sponsor_logos'
    AND (
      (SELECT private.is_global_admin((SELECT auth.uid())))
      OR (
        split_part(storage.objects.name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
        AND EXISTS (
          SELECT 1
          FROM public.sponsor_users
          WHERE sponsor_users.sponsor_id::text = split_part(storage.objects.name, '/', 1)
            AND sponsor_users.user_id = (SELECT auth.uid())
        )
      )
    )
  );

ALTER POLICY "Admins can delete logos" ON storage.objects
  TO authenticated
  USING (
    bucket_id = 'sponsor_logos'
    AND (SELECT private.is_global_admin((SELECT auth.uid())))
  );

ALTER POLICY "Global admins can upload social media assets" ON storage.objects
  TO authenticated
  WITH CHECK (
    bucket_id = 'social_media_assets'
    AND (SELECT private.is_global_admin((SELECT auth.uid())))
  );

ALTER POLICY "Global admins can update social media assets" ON storage.objects
  TO authenticated
  USING (
    bucket_id = 'social_media_assets'
    AND (SELECT private.is_global_admin((SELECT auth.uid())))
  )
  WITH CHECK (
    bucket_id = 'social_media_assets'
    AND (SELECT private.is_global_admin((SELECT auth.uid())))
  );

ALTER POLICY "Global admins can delete social media assets" ON storage.objects
  TO authenticated
  USING (
    bucket_id = 'social_media_assets'
    AND (SELECT private.is_global_admin((SELECT auth.uid())))
  );
