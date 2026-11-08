CREATE TABLE public.bank_credit_requirements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_id uuid NOT NULL REFERENCES public.bancos_parceiros(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  required boolean NOT NULL DEFAULT true,
  template_content text NOT NULL DEFAULT '' CHECK (char_length(template_content) <= 10000),
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX bank_credit_requirements_bank_order_idx
  ON public.bank_credit_requirements (bank_id, sort_order, created_at);

ALTER TABLE public.bank_credit_requirements ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bank_credit_requirements TO authenticated;
GRANT ALL ON public.bank_credit_requirements TO service_role;

CREATE POLICY "authenticated users view active bank requirements"
  ON public.bank_credit_requirements FOR SELECT TO authenticated
  USING (
    is_active
    AND EXISTS (
      SELECT 1
      FROM public.bancos_parceiros b
      WHERE b.id = bank_credit_requirements.bank_id
        AND b.ativo = true
    )
  );

CREATE POLICY "bank owners manage their requirements"
  ON public.bank_credit_requirements FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.bancos_parceiros b
      WHERE b.id = bank_credit_requirements.bank_id
        AND b.owner_user_id = auth.uid()
    )
    OR public.has_role(auth.uid(), 'admin')
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.bancos_parceiros b
      WHERE b.id = bank_credit_requirements.bank_id
        AND b.owner_user_id = auth.uid()
    )
    OR public.has_role(auth.uid(), 'admin')
  );

CREATE TRIGGER trg_bank_credit_requirements_updated
  BEFORE UPDATE ON public.bank_credit_requirements
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'::public.app_role
FROM auth.users
WHERE lower(email) = 'moiseslucamba2020@gmail.com'
ON CONFLICT (user_id, role) DO NOTHING;
