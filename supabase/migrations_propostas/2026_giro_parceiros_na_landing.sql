CREATE TABLE IF NOT EXISTS public.landing_partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_type text NOT NULL
    CHECK (partner_type IN ('empresa', 'fornecedor', 'financiador')),
  source_id uuid NOT NULL,
  display_name text NOT NULL CHECK (length(trim(display_name)) > 0),
  logo_url text NOT NULL CHECK (logo_url ~ '^https://'),
  published boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (partner_type, source_id)
);

ALTER TABLE public.landing_partners ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.landing_partners TO authenticated;

CREATE POLICY landing_partners_admin_select
  ON public.landing_partners FOR SELECT TO authenticated
  USING (public.tem_papel(auth.uid(), 'admin'));

CREATE POLICY landing_partners_admin_insert
  ON public.landing_partners FOR INSERT TO authenticated
  WITH CHECK (
    public.tem_papel(auth.uid(), 'admin')
    AND created_by = auth.uid()
  );

CREATE POLICY landing_partners_admin_update
  ON public.landing_partners FOR UPDATE TO authenticated
  USING (public.tem_papel(auth.uid(), 'admin'))
  WITH CHECK (public.tem_papel(auth.uid(), 'admin'));

CREATE POLICY landing_partners_admin_delete
  ON public.landing_partners FOR DELETE TO authenticated
  USING (public.tem_papel(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.validate_landing_partner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  elegivel boolean := false;
BEGIN
  IF NOT public.tem_papel(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Só a administração pode publicar parceiros na landing.';
  END IF;

  IF NEW.published THEN
    CASE NEW.partner_type
      WHEN 'empresa' THEN
        SELECT EXISTS (
          SELECT 1
          FROM public.profiles
          WHERE user_id = NEW.source_id
            AND approval_status = 'approved'
            AND NOT is_blocked
        ) INTO elegivel;
      WHEN 'fornecedor' THEN
        SELECT EXISTS (
          SELECT 1 FROM public.rede_fornecedores
          WHERE id = NEW.source_id AND estado = 'verificado'
        ) INTO elegivel;
      WHEN 'financiador' THEN
        SELECT EXISTS (
          SELECT 1 FROM public.bancos_parceiros
          WHERE id = NEW.source_id AND ativo AND licenca_verificada
        ) INTO elegivel;
      ELSE
        elegivel := false;
    END CASE;

    IF NOT elegivel THEN
      RAISE EXCEPTION 'Só podes publicar empresas aprovadas, fornecedores verificados ou financiadores activos e verificados.';
    END IF;
  END IF;

  NEW.display_name := trim(NEW.display_name);
  NEW.logo_url := trim(NEW.logo_url);
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_landing_partner
  BEFORE INSERT OR UPDATE ON public.landing_partners
  FOR EACH ROW EXECUTE FUNCTION public.validate_landing_partner();

CREATE OR REPLACE VIEW public.landing_partners_public
WITH (security_barrier = true)
AS
SELECT
  lp.id,
  lp.partner_type,
  lp.display_name,
  lp.logo_url
FROM public.landing_partners lp
WHERE lp.published
  AND (
    (lp.partner_type = 'empresa' AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.user_id = lp.source_id
        AND p.approval_status = 'approved'
        AND NOT p.is_blocked
    ))
    OR (lp.partner_type = 'fornecedor' AND EXISTS (
      SELECT 1 FROM public.rede_fornecedores rf
      WHERE rf.id = lp.source_id AND rf.estado = 'verificado'
    ))
    OR (lp.partner_type = 'financiador' AND EXISTS (
      SELECT 1 FROM public.bancos_parceiros bp
      WHERE bp.id = lp.source_id AND bp.ativo AND bp.licenca_verificada
    ))
  );

GRANT SELECT ON public.landing_partners_public TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.remove_ineligible_landing_partners()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_TABLE_NAME = 'profiles' THEN
    IF NEW.approval_status <> 'approved' OR NEW.is_blocked THEN
      DELETE FROM public.landing_partners
      WHERE partner_type = 'empresa' AND source_id = NEW.user_id;
    END IF;
  ELSIF TG_TABLE_NAME = 'rede_fornecedores' THEN
    IF NEW.estado <> 'verificado' THEN
      DELETE FROM public.landing_partners
      WHERE partner_type = 'fornecedor' AND source_id = NEW.id;
    END IF;
  ELSIF TG_TABLE_NAME = 'bancos_parceiros' THEN
    IF NOT NEW.ativo OR NOT NEW.licenca_verificada THEN
      DELETE FROM public.landing_partners
      WHERE partner_type = 'financiador' AND source_id = NEW.id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_hide_unapproved_landing_company
  AFTER UPDATE OF approval_status, is_blocked ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.remove_ineligible_landing_partners();

CREATE TRIGGER trg_hide_unverified_landing_supplier
  AFTER UPDATE OF estado ON public.rede_fornecedores
  FOR EACH ROW EXECUTE FUNCTION public.remove_ineligible_landing_partners();

CREATE TRIGGER trg_hide_inactive_landing_financier
  AFTER UPDATE OF ativo, licenca_verificada ON public.bancos_parceiros
  FOR EACH ROW EXECUTE FUNCTION public.remove_ineligible_landing_partners();
