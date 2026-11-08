-- PROPOSTA APENAS: não copiar para supabase/migrations nem executar sem revisão.
-- O projecto já possui public.desembolsos; pedido_desembolsos guarda o hash e
-- a autoria do registo associado, sem substituir nem executar o desembolso.
-- Escritas de documentos, hashes, políticas e acessos devem passar por Edge
-- Functions/triggers seguros, não por valores controlados directamente pelo cliente.
-- Hashes de conteúdo devem ser calculados no servidor. Nunca aceite um hash
-- enviado pelo cliente como prova de integridade. Storage precisa de políticas
-- privadas próprias para validar pedido, proprietário e consentimento activo.
-- A verificação do NIF pela rede, o bloqueio de fornecedor ligado ao tomador e
-- a segunda proforma acima do limite também precisam de validação no servidor.

BEGIN;

CREATE TABLE public.pedido_proformas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id uuid NOT NULL REFERENCES public.pedidos_credito(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  nome_ficheiro text NOT NULL,
  categoria text NOT NULL,
  validade date,
  fornecedor_nif text,
  estado text NOT NULL DEFAULT 'em_validacao'
    CHECK (estado IN ('em_validacao', 'validado', 'rejeitado')),
  hash_conteudo char(64) NOT NULL CHECK (hash_conteudo ~ '^[0-9a-f]{64}$'),
  autor_user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pedido_id, storage_path)
);

CREATE TABLE public.pedido_desembolsos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  desembolso_id uuid NOT NULL UNIQUE REFERENCES public.desembolsos(id) ON DELETE RESTRICT,
  hash_conteudo char(64) NOT NULL CHECK (hash_conteudo ~ '^[0-9a-f]{64}$'),
  autor_user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.pedido_comprovativos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id uuid NOT NULL REFERENCES public.pedidos_credito(id) ON DELETE CASCADE,
  desembolso_id uuid REFERENCES public.desembolsos(id) ON DELETE SET NULL,
  tipo text NOT NULL CHECK (tipo IN ('fatura', 'comprovativo_pagamento', 'recibo', 'outro')),
  storage_path text NOT NULL,
  nome_ficheiro text NOT NULL,
  estado text NOT NULL DEFAULT 'em_validacao'
    CHECK (estado IN ('em_validacao', 'validado', 'rejeitado')),
  hash_conteudo char(64) NOT NULL CHECK (hash_conteudo ~ '^[0-9a-f]{64}$'),
  autor_user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pedido_id, storage_path)
);

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE public.rede_fornecedores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fornecedor_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  nome_comercial text NOT NULL,
  nif text NOT NULL UNIQUE,
  categoria text NOT NULL,
  descricao text,
  contacto_email text,
  contacto_telefone text,
  estado text NOT NULL DEFAULT 'por_verificar'
    CHECK (estado IN ('por_verificar', 'verificado', 'rejeitado', 'suspenso')),
  hash_conteudo char(64) CHECK (hash_conteudo IS NULL OR hash_conteudo ~ '^[0-9a-f]{64}$'),
  autor_user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  verificado_por uuid REFERENCES auth.users(id),
  verificado_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (estado = 'verificado' AND verificado_por IS NOT NULL AND verificado_em IS NOT NULL AND hash_conteudo IS NOT NULL)
    OR (estado <> 'verificado' AND verificado_por IS NULL AND verificado_em IS NULL)
  ),
  CHECK (contacto_email IS NOT NULL OR contacto_telefone IS NOT NULL)
);

CREATE TABLE public.politicas_financiador (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  banco_id uuid NOT NULL REFERENCES public.bancos_parceiros(id) ON DELETE CASCADE,
  aceita_rede_giro boolean NOT NULL DEFAULT false,
  aceita_fornecedor_externo boolean NOT NULL DEFAULT false,
  aceita_compra_tomador boolean NOT NULL DEFAULT false,
  limite_segunda_proforma numeric(18, 2) CHECK (limite_segunda_proforma IS NULL OR limite_segunda_proforma >= 0),
  hash_conteudo char(64) NOT NULL CHECK (hash_conteudo ~ '^[0-9a-f]{64}$'),
  autor_user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);

CREATE TABLE public.acessos_financiador (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id uuid NOT NULL REFERENCES public.pedidos_credito(id) ON DELETE CASCADE,
  banco_id uuid NOT NULL REFERENCES public.bancos_parceiros(id) ON DELETE CASCADE,
  empresa_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token_hash char(64) NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  hash_conteudo char(64) NOT NULL CHECK (hash_conteudo ~ '^[0-9a-f]{64}$'),
  autor_user_id uuid NOT NULL REFERENCES auth.users(id),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  last_accessed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > created_at),
  CHECK (revoked_at IS NULL OR revoked_at >= created_at)
);

CREATE INDEX pedido_proformas_pedido_idx ON public.pedido_proformas (pedido_id, created_at DESC);
CREATE INDEX pedido_comprovativos_pedido_idx ON public.pedido_comprovativos (pedido_id, created_at DESC);
CREATE INDEX acessos_financiador_pedido_banco_idx
  ON public.acessos_financiador (pedido_id, banco_id, expires_at DESC);
CREATE UNIQUE INDEX politicas_financiador_activas_idx
  ON public.politicas_financiador (banco_id)
  WHERE revoked_at IS NULL;

ALTER TABLE public.pedido_proformas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pedido_desembolsos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pedido_comprovativos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rede_fornecedores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.politicas_financiador ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acessos_financiador ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.pedido_proformas FORCE ROW LEVEL SECURITY;
ALTER TABLE public.pedido_desembolsos FORCE ROW LEVEL SECURITY;
ALTER TABLE public.pedido_comprovativos FORCE ROW LEVEL SECURITY;
ALTER TABLE public.rede_fornecedores FORCE ROW LEVEL SECURITY;
ALTER TABLE public.politicas_financiador FORCE ROW LEVEL SECURITY;
ALTER TABLE public.acessos_financiador FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.pedido_proformas, public.pedido_desembolsos,
  public.pedido_comprovativos, public.rede_fornecedores,
  public.politicas_financiador, public.acessos_financiador
  FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.pedido_proformas TO authenticated;
GRANT SELECT ON public.pedido_desembolsos TO authenticated;
GRANT SELECT ON public.pedido_comprovativos TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.rede_fornecedores TO authenticated;
GRANT SELECT ON public.politicas_financiador TO authenticated;
GRANT SELECT (
  id, pedido_id, banco_id, empresa_user_id, hash_conteudo,
  autor_user_id, expires_at, revoked_at, last_accessed_at, created_at
) ON public.acessos_financiador TO authenticated;
GRANT ALL ON public.pedido_proformas, public.pedido_desembolsos,
  public.pedido_comprovativos, public.rede_fornecedores,
  public.politicas_financiador, public.acessos_financiador
  TO service_role;

CREATE POLICY pedido_proformas_select ON public.pedido_proformas
  FOR SELECT TO authenticated
  USING (
    public.tem_papel(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.pedidos_credito p
      WHERE p.id = pedido_proformas.pedido_id AND p.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.pedidos_credito p
      JOIN public.acessos_financiador a
        ON a.pedido_id = p.id
       AND a.banco_id = public.banco_do_utilizador(auth.uid())
       AND a.expires_at > now()
       AND a.revoked_at IS NULL
      WHERE p.id = pedido_proformas.pedido_id
        AND p.banco_id = a.banco_id
        AND public.has_active_bank_consent(p.user_id, a.banco_id, p.id)
    )
  );

CREATE POLICY pedido_desembolsos_select ON public.pedido_desembolsos
  FOR SELECT TO authenticated
  USING (
    public.tem_papel(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1
      FROM public.desembolsos d
      JOIN public.pedidos_credito p ON p.id = d.pedido_id
      WHERE d.id = pedido_desembolsos.desembolso_id
        AND (p.user_id = auth.uid() OR d.banco_id = public.banco_do_utilizador(auth.uid()))
    )
  );

CREATE POLICY pedido_comprovativos_select ON public.pedido_comprovativos
  FOR SELECT TO authenticated
  USING (
    public.tem_papel(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.pedidos_credito p
      WHERE p.id = pedido_comprovativos.pedido_id AND p.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.pedidos_credito p
      JOIN public.acessos_financiador a
        ON a.pedido_id = p.id
       AND a.banco_id = public.banco_do_utilizador(auth.uid())
       AND a.expires_at > now()
       AND a.revoked_at IS NULL
      WHERE p.id = pedido_comprovativos.pedido_id
        AND p.banco_id = a.banco_id
        AND public.has_active_bank_consent(p.user_id, a.banco_id, p.id)
    )
  );

CREATE POLICY rede_fornecedores_select ON public.rede_fornecedores
  FOR SELECT TO authenticated
  USING (
    estado = 'verificado'
    OR fornecedor_user_id = auth.uid()
    OR public.tem_papel(auth.uid(), 'admin')
  );

CREATE POLICY rede_fornecedores_insert ON public.rede_fornecedores
  FOR INSERT TO authenticated
  WITH CHECK (
    autor_user_id = auth.uid()
    AND estado = 'por_verificar'
    AND hash_conteudo IS NULL
    AND verificado_por IS NULL
    AND verificado_em IS NULL
    AND (
      fornecedor_user_id = auth.uid()
      OR (fornecedor_user_id IS NULL AND public.tem_papel(auth.uid(), 'admin'))
    )
  );

CREATE POLICY rede_fornecedores_update_admin ON public.rede_fornecedores
  FOR UPDATE TO authenticated
  USING (public.tem_papel(auth.uid(), 'admin'))
  WITH CHECK (
    (estado = 'verificado' AND verificado_por = auth.uid() AND verificado_em IS NOT NULL AND hash_conteudo IS NOT NULL)
    OR (estado <> 'verificado' AND verificado_por IS NULL AND verificado_em IS NULL)
  );

CREATE FUNCTION public.registar_verificacao_rede_fornecedores()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.estado = 'verificado' THEN
    IF TG_OP <> 'UPDATE' OR NOT public.tem_papel(auth.uid(), 'admin') THEN
      RAISE EXCEPTION 'A verificação de fornecedores só pode ser feita pela administração.';
    END IF;
    NEW.verificado_por := auth.uid();
    NEW.verificado_em := now();
    NEW.hash_conteudo := encode(
      extensions.digest(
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
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_rede_fornecedores_verificacao
  BEFORE INSERT OR UPDATE ON public.rede_fornecedores
  FOR EACH ROW EXECUTE FUNCTION public.registar_verificacao_rede_fornecedores();

CREATE TRIGGER trg_rede_fornecedores_updated
  BEFORE UPDATE ON public.rede_fornecedores
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY politicas_financiador_select ON public.politicas_financiador
  FOR SELECT TO authenticated
  USING (
    public.tem_papel(auth.uid(), 'admin')
    OR banco_id = public.banco_do_utilizador(auth.uid())
  );

CREATE POLICY acessos_financiador_select ON public.acessos_financiador
  FOR SELECT TO authenticated
  USING (
    empresa_user_id = auth.uid()
    OR banco_id = public.banco_do_utilizador(auth.uid())
    OR public.tem_papel(auth.uid(), 'admin')
  );

-- Não há políticas/grants de escrita para authenticated em tabelas que
-- contêm hashes de conteúdo ou de token. A Edge Function deve verificar JWT,
-- propriedade do pedido, banco associado e consentimento antes de criar linhas,
-- validar tokens e actualizar estados de validação, revogação ou leitura.
-- O hash do token nunca é concedido em SELECT.

COMMIT;
