CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.is_global_admin(user_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = user_uid AND role = 'global_admin'
  );
$$;

REVOKE ALL ON FUNCTION private.is_global_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_global_admin(uuid) TO authenticated, service_role;
