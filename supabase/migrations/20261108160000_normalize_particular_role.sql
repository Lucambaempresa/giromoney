CREATE OR REPLACE FUNCTION public.normalize_giro_signup_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  account_kind text;
BEGIN
  account_kind := COALESCE(NEW.raw_user_meta_data->>'account_type', 'particular');

  IF account_kind = 'particular'
    AND NOT public.has_role(NEW.id, 'admin')
    AND EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = NEW.id AND role::text = 'operador'
    ) THEN
    DELETE FROM public.user_roles
    WHERE user_id = NEW.id AND role::text = 'operador';

    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'comprador'::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS zz_normalize_giro_signup_role ON auth.users;
CREATE TRIGGER zz_normalize_giro_signup_role
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.normalize_giro_signup_role();