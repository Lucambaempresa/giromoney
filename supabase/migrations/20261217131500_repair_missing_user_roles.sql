INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'admin'::public.app_role
FROM auth.users u
WHERE lower(u.email) IN ('moiseslucamba2020@gmail.com', 'inforcambainfowork@gmail.com')
ON CONFLICT (user_id, role) DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
SELECT p.user_id, 'banco'::public.app_role
FROM public.profiles p
WHERE (
    lower(trim(COALESCE(p.account_type, ''))) IN ('banco', 'financiador')
    OR lower(trim(COALESCE(p.tipo, ''))) IN ('banco', 'financiador')
  )
  AND EXISTS (
    SELECT 1
    FROM public.bancos_parceiros b
    WHERE b.owner_user_id = p.user_id
  )
ON CONFLICT (user_id, role) DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
SELECT p.user_id, 'seguradora'::public.app_role
FROM public.profiles p
WHERE (
    lower(trim(COALESCE(p.account_type, ''))) = 'seguradora'
    OR lower(trim(COALESCE(p.tipo, ''))) = 'seguradora'
  )
  AND EXISTS (
    SELECT 1
    FROM public.seguradoras_parceiras s
    WHERE s.owner_user_id = p.user_id
  )
ON CONFLICT (user_id, role) DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
SELECT
  p.user_id,
  CASE
    WHEN lower(trim(COALESCE(p.account_type, ''))) = 'contador'
      OR lower(trim(COALESCE(p.tipo, ''))) = 'contador'
      THEN 'contador'::public.app_role
    WHEN lower(trim(COALESCE(p.account_type, ''))) IN ('mpme', 'empresa', 'vendedor')
      OR lower(trim(COALESCE(p.tipo, ''))) IN ('mpme', 'empresa', 'vendedor')
      THEN 'operador'::public.app_role
    WHEN lower(trim(COALESCE(p.account_type, ''))) IN ('particular', 'comprador')
      OR lower(trim(COALESCE(p.tipo, ''))) IN ('particular', 'comprador')
      THEN 'comprador'::public.app_role
  END
FROM public.profiles p
WHERE NOT EXISTS (
    SELECT 1 FROM public.user_roles r WHERE r.user_id = p.user_id
  )
  AND lower(p.email) NOT IN ('moiseslucamba2020@gmail.com', 'inforcambainfowork@gmail.com')
  AND lower(trim(COALESCE(p.account_type, ''))) NOT IN ('banco', 'financiador', 'seguradora')
  AND lower(trim(COALESCE(p.tipo, ''))) NOT IN ('banco', 'financiador', 'seguradora')
  AND (
    lower(trim(COALESCE(p.account_type, ''))) IN ('contador', 'mpme', 'empresa', 'vendedor', 'particular', 'comprador')
    OR lower(trim(COALESCE(p.tipo, ''))) IN ('contador', 'mpme', 'empresa', 'vendedor', 'particular', 'comprador')
  )
ON CONFLICT (user_id, role) DO NOTHING;

CREATE OR REPLACE FUNCTION public.sync_bank_partner_user_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.owner_user_id IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.user_id = NEW.owner_user_id
      AND (
        lower(trim(COALESCE(p.account_type, ''))) IN ('banco', 'financiador')
        OR lower(trim(COALESCE(p.tipo, ''))) IN ('banco', 'financiador')
      )
  ) THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.owner_user_id, 'banco'::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_bank_partner_user_role ON public.bancos_parceiros;
CREATE TRIGGER trg_sync_bank_partner_user_role
  AFTER INSERT OR UPDATE OF owner_user_id ON public.bancos_parceiros
  FOR EACH ROW EXECUTE FUNCTION public.sync_bank_partner_user_role();
