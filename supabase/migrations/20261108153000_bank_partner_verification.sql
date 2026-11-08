ALTER TABLE public.bancos_parceiros
  ADD COLUMN IF NOT EXISTS tipo text NOT NULL DEFAULT 'banco',
  ADD COLUMN IF NOT EXISTS licenca_bna text,
  ADD COLUMN IF NOT EXISTS licenca_verificada boolean NOT NULL DEFAULT false;

GRANT INSERT, UPDATE, DELETE ON public.bancos_parceiros TO authenticated;

CREATE POLICY "bank owners view their own registration"
  ON public.bancos_parceiros FOR SELECT TO authenticated
  USING (owner_user_id = auth.uid());

UPDATE public.bancos_parceiros b
SET owner_user_id = p.user_id
FROM public.profiles p
WHERE b.owner_user_id IS NULL
  AND b.email_analista IS NOT NULL
  AND lower(b.email_analista) = lower(p.email)
  AND p.account_type IN ('banco', 'financiador');

UPDATE public.bancos_parceiros b
SET licenca_bna = COALESCE(b.licenca_bna, p.licenca_numero),
    tipo = CASE WHEN p.account_type = 'banco' THEN 'banco' ELSE 'outro' END
FROM public.profiles p
WHERE p.user_id = b.owner_user_id;

UPDATE public.bancos_parceiros
SET ativo = false
WHERE NOT licenca_verificada OR owner_user_id IS NULL OR NULLIF(trim(licenca_bna), '') IS NULL;

ALTER TABLE public.bancos_parceiros
  ALTER COLUMN ativo SET DEFAULT false;

CREATE OR REPLACE FUNCTION public.enforce_bank_partner_verification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  profile_license text;
  account_kind text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.owner_user_id IS NOT NULL THEN
      SELECT licenca_numero, account_type
      INTO profile_license, account_kind
      FROM public.profiles
      WHERE user_id = NEW.owner_user_id;

      NEW.licenca_bna := COALESCE(NEW.licenca_bna, profile_license);
      NEW.tipo := CASE WHEN account_kind = 'banco' THEN 'banco' ELSE 'outro' END;
    END IF;
    NEW.licenca_verificada := false;
    NEW.ativo := false;
  ELSE
    IF NEW.licenca_verificada AND NOT OLD.licenca_verificada
      AND NOT public.tem_papel(auth.uid(), 'admin') THEN
      RAISE EXCEPTION 'Só a administração pode verificar a licença do financiador.';
    END IF;
    IF NEW.ativo AND (
      NOT NEW.licenca_verificada
      OR NEW.owner_user_id IS NULL
      OR NULLIF(trim(NEW.licenca_bna), '') IS NULL
    ) THEN
      RAISE EXCEPTION 'O financiador precisa de uma conta associada e licença BNA verificada antes de ser activado.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_bank_partner_verification ON public.bancos_parceiros;
CREATE TRIGGER trg_enforce_bank_partner_verification
  BEFORE INSERT OR UPDATE ON public.bancos_parceiros
  FOR EACH ROW EXECUTE FUNCTION public.enforce_bank_partner_verification();