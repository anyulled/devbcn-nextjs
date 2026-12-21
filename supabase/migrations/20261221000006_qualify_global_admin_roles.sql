CREATE OR REPLACE FUNCTION public.is_global_admin(user_uid uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = user_uid AND role = 'global_admin'
  );
END;
$$;
