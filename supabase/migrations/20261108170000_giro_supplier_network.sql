CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS public.rede_fornecedores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fornecedor_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  nome_comercial text NOT NULL,
  nif text NOT NULL UNIQUE CHECK (nif ~ '^\d{9,14}$'),
  categoria text NOT NULL,
  descricao text,
  contacto_email text,
  contacto_telefone text,
  estado text NOT NULL DEFAULT 'por_verificar'
    CHECK (estado IN ('por_verificar', 'verificado', 'rejeitado', 'suspenso')),
  hash_conteudo char(64) CHECK (hash_conteudo IS NULL OR hash_conteudo ~ '^[0-9a-f]{64}$'),
  autor_user_id uuid NOT NULL REFERENCES auth.users(id),
  verificado_por uuid REFERENCES auth.users(id),
  verificado_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (contacto_email IS NOT NULL OR contacto_telefone IS NOT NULL),
  CHECK (
    (estado = 'verificado' AND verificado_por IS NOT NULL AND verificado_em IS NOT NULL AND hash_conteudo IS NOT NULL)
    OR (estado <> 'verificado' AND verificado_por IS NULL AND verificado_em IS NULL AND hash_conteudo IS NULL)
  )
);

GRANT SELECT, INSERT, UPDATE ON public.rede_fornecedores TO authenticated;
GRANT ALL ON public.rede_fornecedores TO service_role;
ALTER TABLE public.rede_fornecedores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rede_fornecedores FORCE ROW LEVEL SECURITY;

CREATE POLICY "verified suppliers and owners are visible"
  ON public.rede_fornecedores FOR SELECT TO authenticated
  USING (
    estado = 'verificado'
    OR fornecedor_user_id = auth.uid()
    OR public.tem_papel(auth.uid(), 'admin')
  );

CREATE POLICY "owners and admins submit suppliers for review"
  ON public.rede_fornecedores FOR INSERT TO authenticated
  WITH CHECK (
    autor_user_id = auth.uid()
    AND estado = 'por_verificar'
    AND hash_conteudo IS NULL
    AND verificado_por IS NULL
    AND verificado_em IS NULL
    AND (
      public.tem_papel(auth.uid(), 'admin')
      OR fornecedor_user_id = auth.uid()
    )
  );

CREATE POLICY "admins verify network suppliers"
  ON public.rede_fornecedores FOR UPDATE TO authenticated
  USING (public.tem_papel(auth.uid(), 'admin'))
  WITH CHECK (
    (estado = 'verificado' AND verificado_por = auth.uid() AND verificado_em IS NOT NULL AND hash_conteudo IS NOT NULL)
    OR (estado <> 'verificado' AND verificado_por IS NULL AND verificado_em IS NULL AND hash_conteudo IS NULL)
  );

CREATE OR REPLACE FUNCTION public.stamp_rede_fornecedor_verification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NEW.estado = 'verificado' THEN
    IF TG_OP <> 'UPDATE' OR NOT public.tem_papel(auth.uid(), 'admin') THEN
      RAISE EXCEPTION 'Só a administração pode verificar um fornecedor da rede.';
    END IF;
    NEW.verificado_por := auth.uid();
    NEW.verificado_em := now();
    NEW.hash_conteudo := encode(
      digest(
        convert_to(
          (to_jsonb(NEW) - ARRAY['hash_conteudo', 'verificado_por', 'verificado_em', 'updated_at'])::text,
          'UTF8'
        ),
        'sha256'
      ),
      'hex'
    );
  ELSE
    NEW.verificado_por := NULL;
    NEW.verificado_em := NULL;
    NEW.hash_conteudo := NULL;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_stamp_rede_fornecedor_verification
  BEFORE INSERT OR UPDATE ON public.rede_fornecedores
  FOR EACH ROW EXECUTE FUNCTION public.stamp_rede_fornecedor_verification();