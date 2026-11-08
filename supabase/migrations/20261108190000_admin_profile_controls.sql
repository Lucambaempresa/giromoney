ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS page_permissions jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS is_blocked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS block_reason text,
  ADD COLUMN IF NOT EXISTS blocked_at timestamptz,
  ADD COLUMN IF NOT EXISTS blocked_by uuid REFERENCES auth.users(id);

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_page_permissions_object
  CHECK (jsonb_typeof(page_permissions) = 'object') NOT VALID;

CREATE OR REPLACE FUNCTION public.protect_admin_profile_controls()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.tem_papel(auth.uid(), 'admin') AND (
    NEW.page_permissions IS DISTINCT FROM OLD.page_permissions
    OR NEW.is_blocked IS DISTINCT FROM OLD.is_blocked
    OR NEW.block_reason IS DISTINCT FROM OLD.block_reason
    OR NEW.blocked_at IS DISTINCT FROM OLD.blocked_at
    OR NEW.blocked_by IS DISTINCT FROM OLD.blocked_by
    OR NEW.approval_status IS DISTINCT FROM OLD.approval_status
    OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
    OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
    OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason
  ) THEN
    RAISE EXCEPTION 'Só a administração pode alterar permissões, bloqueios ou aprovação de contas.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_admin_profile_controls ON public.profiles;
CREATE TRIGGER trg_protect_admin_profile_controls
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_admin_profile_controls();

CREATE OR REPLACE FUNCTION public.mark_giro_institution_signup_pending()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  account_kind text;
BEGIN
  account_kind := COALESCE(NEW.raw_user_meta_data->>'account_type', 'particular');
  IF account_kind IN ('mpme', 'empresa', 'banco', 'financiador', 'seguradora') THEN
    UPDATE public.profiles
    SET approval_status = 'pending', approved_at = NULL, approved_by = NULL
    WHERE user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS zzzz_mark_giro_institution_signup_pending ON auth.users;
CREATE TRIGGER zzzz_mark_giro_institution_signup_pending
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.mark_giro_institution_signup_pending();