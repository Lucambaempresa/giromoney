-- PROPOSTA - não executar antes da aprovação
-- Extensão aditiva do portal do financiador.
-- Mapeamento de papéis existente:
-- PME: operador ou contador
-- Financiador: banco
-- Admin do Giro: admin

BEGIN;

-- ---------------------------------------------------------------------------
-- Extensões não destrutivas da organização financiadora existente
-- ---------------------------------------------------------------------------
ALTER TABLE public.bancos_parceiros
  ADD COLUMN IF NOT EXISTS owner_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS nif text,
  ADD COLUMN IF NOT EXISTS estado text NOT NULL DEFAULT 'pendente',
  ADD COLUMN IF NOT EXISTS contactos jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS limite_maximo_emprestimo numeric(15,2);

DO $$ BEGIN
  ALTER TABLE public.bancos_parceiros
    ADD CONSTRAINT bancos_estado_check
    CHECK (estado IN ('pendente', 'aprovado', 'suspenso'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.bancos_parceiros
    ADD CONSTRAINT bancos_tipo_check
    CHECK (tipo IN ('banco', 'microcredito'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS bancos_owner_unique
  ON public.bancos_parceiros(owner_user_id)
  WHERE owner_user_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS bancos_nif_unique
  ON public.bancos_parceiros(nif)
  WHERE nif IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.produtos_financiamento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  banco_id uuid NOT NULL REFERENCES public.bancos_parceiros(id) ON DELETE CASCADE,
  nome text NOT NULL,
  activo boolean NOT NULL DEFAULT true,
  ticket_minimo numeric(15,2) NOT NULL CHECK (ticket_minimo >= 0),
  ticket_maximo numeric(15,2) NOT NULL CHECK (ticket_maximo >= ticket_minimo),
  limite_maximo_emprestimo numeric(15,2) CHECK (
    limite_maximo_emprestimo IS NULL OR limite_maximo_emprestimo >= ticket_maximo
  ),
  prazo_minimo_meses integer NOT NULL CHECK (prazo_minimo_meses > 0),
  prazo_maximo_meses integer NOT NULL CHECK (prazo_maximo_meses >= prazo_minimo_meses),
  taxa_mensal numeric(8,4) NOT NULL CHECK (taxa_mensal >= 0),
  taxa_periodicidade text NOT NULL DEFAULT 'mensal'
    CHECK (taxa_periodicidade IN ('mensal', 'anual', 'flat', 'outro', 'sem_juros')),
  score_minimo integer CHECK (score_minimo BETWEEN 0 AND 1000),
  faturacao_media_minima numeric(15,2) CHECK (faturacao_media_minima >= 0),
  setores_permitidos text[] NOT NULL DEFAULT '{}',
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.giro_feature_flags (
  chave text PRIMARY KEY,
  activo boolean NOT NULL DEFAULT false,
  configuracao jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES auth.users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.giro_feature_flags (chave, activo, configuracao)
VALUES
  ('kwik_payments', false, '{"manual_only":true}'::jsonb),
  ('open_banking', false, '{"credentials_required":false}'::jsonb)
ON CONFLICT (chave) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Dossier e consentimento
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dossier_pedidos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id uuid NOT NULL UNIQUE REFERENCES public.pedidos_credito(id) ON DELETE CASCADE,
  empresa_id uuid REFERENCES public.empresas(id) ON DELETE SET NULL,
  score_estimado integer CHECK (score_estimado BETWEEN 0 AND 1000),
  fatores jsonb NOT NULL DEFAULT '{}'::jsonb,
  faturacao_media numeric(15,2),
  estabilidade jsonb NOT NULL DEFAULT '{}'::jsonb,
  concentracao_clientes jsonb NOT NULL DEFAULT '{}'::jsonb,
  historico_pagamentos jsonb NOT NULL DEFAULT '{}'::jsonb,
  gerado_em timestamptz NOT NULL DEFAULT now(),
  gerado_por uuid REFERENCES auth.users(id)
);

ALTER TABLE public.consent_events
  ADD COLUMN IF NOT EXISTS finalidade text,
  ADD COLUMN IF NOT EXISTS revogado_em timestamptz,
  ADD COLUMN IF NOT EXISTS revogado_por uuid REFERENCES auth.users(id);

CREATE TABLE IF NOT EXISTS public.giro_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  banco_id uuid REFERENCES public.bancos_parceiros(id) ON DELETE SET NULL,
  pedido_id uuid REFERENCES public.pedidos_credito(id) ON DELETE SET NULL,
  empresa_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  acao text NOT NULL,
  entidade text,
  entidade_id uuid,
  detalhe jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_hash text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS giro_audit_log_pedido_idx
  ON public.giro_audit_log(pedido_id, created_at DESC);
CREATE INDEX IF NOT EXISTS giro_audit_log_banco_idx
  ON public.giro_audit_log(banco_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Oferta, aceite digital e contrato
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ofertas_financiamento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id uuid NOT NULL REFERENCES public.pedidos_credito(id) ON DELETE RESTRICT,
  produto_id uuid REFERENCES public.produtos_financiamento(id) ON DELETE SET NULL,
  banco_id uuid NOT NULL REFERENCES public.bancos_parceiros(id) ON DELETE RESTRICT,
  valor numeric(15,2) NOT NULL CHECK (valor > 0),
  prazo_meses integer NOT NULL CHECK (prazo_meses > 0),
  taxa numeric(8,4) NOT NULL CHECK (taxa >= 0),
  taxa_periodicidade text NOT NULL
    CHECK (taxa_periodicidade IN ('mensal', 'anual', 'flat', 'outro', 'sem_juros')),
  numero_prestacoes integer NOT NULL CHECK (numero_prestacoes > 0),
  comissao_giro_percentagem numeric(7,4) NOT NULL DEFAULT 0 CHECK (
    comissao_giro_percentagem BETWEEN 0 AND 100
  ),
  comissao_giro_paga_por text NOT NULL DEFAULT 'financiador'
    CHECK (comissao_giro_paga_por IN ('financiador', 'pme', 'ambos')),
  estado text NOT NULL DEFAULT 'enviada'
    CHECK (estado IN ('enviada', 'aceite', 'recusada', 'expirada', 'cancelada')),
  motivo text,
  enviada_por uuid NOT NULL REFERENCES auth.users(id),
  enviada_em timestamptz NOT NULL DEFAULT now(),
  aceite_em timestamptz,
  aceite_hash text,
  aceite_ip_hash text,
  expira_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS oferta_aceite_unica
  ON public.ofertas_financiamento(pedido_id)
  WHERE estado = 'aceite';

CREATE TABLE IF NOT EXISTS public.contratos_financiamento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  oferta_id uuid NOT NULL UNIQUE REFERENCES public.ofertas_financiamento(id) ON DELETE RESTRICT,
  pedido_id uuid NOT NULL REFERENCES public.pedidos_credito(id) ON DELETE RESTRICT,
  banco_id uuid NOT NULL REFERENCES public.bancos_parceiros(id) ON DELETE RESTRICT,
  versao integer NOT NULL DEFAULT 1 CHECK (versao > 0),
  pdf_path text,
  hash_documento text,
  aceite_pme_em timestamptz,
  aceite_pme_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Desembolso por fases
-- ---------------------------------------------------------------------------
ALTER TABLE public.desembolsos
  ADD COLUMN IF NOT EXISTS metodo text,
  ADD COLUMN IF NOT EXISTS comprovativo_path text,
  ADD COLUMN IF NOT EXISTS confirmado_pme_em timestamptz,
  ADD COLUMN IF NOT EXISTS oferta_id uuid REFERENCES public.ofertas_financiamento(id) ON DELETE SET NULL;

DO $$ BEGIN
  ALTER TABLE public.desembolsos
    ADD CONSTRAINT desembolsos_metodo_check
    CHECK (metodo IS NULL OR metodo IN ('transferencia_iban', 'kwik', 'outro'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.desembolso_tranches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  desembolso_id uuid NOT NULL REFERENCES public.desembolsos(id) ON DELETE CASCADE,
  numero integer NOT NULL CHECK (numero > 0),
  valor numeric(15,2) NOT NULL CHECK (valor > 0),
  data_prevista date,
  estado text NOT NULL DEFAULT 'previsto'
    CHECK (estado IN ('previsto', 'enviado', 'confirmado_pme', 'cancelado')),
  enviado_em timestamptz,
  confirmado_pme_em timestamptz,
  referencia text,
  comprovativo_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(desembolso_id, numero)
);

-- ---------------------------------------------------------------------------
-- Prestações e pagamentos
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.prestacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  desembolso_id uuid NOT NULL REFERENCES public.desembolsos(id) ON DELETE RESTRICT,
  pedido_id uuid NOT NULL REFERENCES public.pedidos_credito(id) ON DELETE RESTRICT,
  banco_id uuid NOT NULL REFERENCES public.bancos_parceiros(id) ON DELETE RESTRICT,
  pme_user_id uuid NOT NULL REFERENCES auth.users(id),
  numero integer NOT NULL CHECK (numero > 0),
  data_vencimento date NOT NULL,
  valor_capital numeric(15,2) NOT NULL CHECK (valor_capital >= 0),
  valor_juros numeric(15,2) NOT NULL CHECK (valor_juros >= 0),
  valor_total numeric(15,2) NOT NULL CHECK (
    valor_total > 0 AND valor_total = valor_capital + valor_juros
  ),
  estado text NOT NULL DEFAULT 'a_vencer'
    CHECK (estado IN ('a_vencer', 'paga', 'em_atraso', 'em_validacao')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(desembolso_id, numero)
);

CREATE TABLE IF NOT EXISTS public.pagamentos_prestacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prestacao_id uuid NOT NULL REFERENCES public.prestacoes(id) ON DELETE RESTRICT,
  submetido_por uuid NOT NULL REFERENCES auth.users(id),
  metodo text NOT NULL CHECK (metodo IN ('multicaixa_referencia', 'transferencia', 'outro')),
  referencia text,
  valor numeric(15,2) NOT NULL CHECK (valor > 0),
  data_pagamento date,
  comprovativo_path text NOT NULL,
  estado text NOT NULL DEFAULT 'aguarda_validacao'
    CHECK (estado IN ('aguarda_validacao', 'confirmado', 'rejeitado')),
  notas text,
  validado_por uuid REFERENCES auth.users(id),
  validado_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Reconciliação manual assistida
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reconciliacao_importacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  banco_id uuid REFERENCES public.bancos_parceiros(id) ON DELETE SET NULL,
  empresa_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  importado_por uuid NOT NULL REFERENCES auth.users(id),
  origem text NOT NULL CHECK (origem IN ('banco', 'pme')),
  formato text NOT NULL CHECK (formato IN ('csv', 'pdf')),
  file_path text NOT NULL,
  nome_ficheiro text NOT NULL,
  estado text NOT NULL DEFAULT 'processado'
    CHECK (estado IN ('processado', 'processar', 'erro', 'cancelado')),
  resumo jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.reconciliacao_movimentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  importacao_id uuid NOT NULL REFERENCES public.reconciliacao_importacoes(id) ON DELETE CASCADE,
  banco_id uuid REFERENCES public.bancos_parceiros(id) ON DELETE SET NULL,
  empresa_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  data_movimento date,
  descricao text,
  referencia text,
  valor numeric(15,2) NOT NULL,
  saldo numeric(15,2),
  hash_linha text,
  confirmado boolean NOT NULL DEFAULT false,
  prestacao_id uuid REFERENCES public.prestacoes(id) ON DELETE SET NULL,
  confirmed_by uuid REFERENCES auth.users(id),
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.reconciliacao_sugestoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  movimento_id uuid NOT NULL REFERENCES public.reconciliacao_movimentos(id) ON DELETE CASCADE,
  prestacao_id uuid REFERENCES public.prestacoes(id) ON DELETE SET NULL,
  fatura_id uuid,
  pontuacao numeric(5,2) NOT NULL CHECK (pontuacao BETWEEN 0 AND 100),
  razoes jsonb NOT NULL DEFAULT '[]'::jsonb,
  estado text NOT NULL DEFAULT 'sugerida'
    CHECK (estado IN ('sugerida', 'confirmada', 'rejeitada')),
  decidida_por uuid REFERENCES auth.users(id),
  decidida_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Comissões
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.comissoes_configuracao (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  produto_id uuid NOT NULL REFERENCES public.produtos_financiamento(id) ON DELETE CASCADE,
  percentagem numeric(7,4) NOT NULL CHECK (percentagem BETWEEN 0 AND 100),
  reparticao_financiador numeric(7,4) NOT NULL DEFAULT 0 CHECK (
    reparticao_financiador BETWEEN 0 AND 100
  ),
  reparticao_pme numeric(7,4) NOT NULL DEFAULT 0 CHECK (
    reparticao_pme BETWEEN 0 AND 100
  ),
  activa_em date NOT NULL,
  termina_em date,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (reparticao_financiador + reparticao_pme = 100),
  CHECK (termina_em IS NULL OR termina_em >= activa_em)
);

CREATE TABLE IF NOT EXISTS public.comissoes_desembolso (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  desembolso_id uuid NOT NULL UNIQUE REFERENCES public.desembolsos(id) ON DELETE RESTRICT,
  produto_id uuid REFERENCES public.produtos_financiamento(id) ON DELETE SET NULL,
  base_calculo numeric(15,2) NOT NULL CHECK (base_calculo >= 0),
  percentagem numeric(7,4) NOT NULL CHECK (percentagem BETWEEN 0 AND 100),
  valor_giro numeric(15,2) NOT NULL CHECK (valor_giro >= 0),
  valor_financiador numeric(15,2) NOT NULL CHECK (valor_financiador >= 0),
  valor_pme numeric(15,2) NOT NULL CHECK (valor_pme >= 0),
  gerada_em timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id)
);

CREATE OR REPLACE VIEW public.relatorios_comissoes_mensais AS
SELECT
  date_trunc('month', c.gerada_em)::date AS mes,
  d.banco_id,
  count(*) AS numero_desembolsos,
  sum(c.base_calculo) AS base_calculo,
  sum(c.valor_giro) AS valor_giro,
  sum(c.valor_financiador) AS valor_financiador,
  sum(c.valor_pme) AS valor_pme
FROM public.comissoes_desembolso c
JOIN public.desembolsos d ON d.id = c.desembolso_id
GROUP BY 1, d.banco_id;

-- ---------------------------------------------------------------------------
-- Segurança e RLS
-- ---------------------------------------------------------------------------
ALTER TABLE public.produtos_financiamento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dossier_pedidos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.giro_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ofertas_financiamento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contratos_financiamento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.desembolso_tranches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prestacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pagamentos_prestacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reconciliacao_importacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reconciliacao_movimentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reconciliacao_sugestoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comissoes_configuracao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comissoes_desembolso ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.giro_feature_flags ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.giro_pode_aceder_pedido(_pedido_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.pedidos_credito p
    WHERE p.id = _pedido_id
      AND (
        p.user_id = auth.uid()
        OR public.tem_papel(auth.uid(), 'admin')
        OR (
          p.banco_id = public.banco_do_utilizador(auth.uid())
          AND public.has_active_bank_consent(p.user_id, p.banco_id, p.id)
        )
      )
  )
$$;

REVOKE ALL ON FUNCTION public.giro_pode_aceder_pedido(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.giro_pode_aceder_pedido(uuid) TO authenticated;

-- Produtos: instituição proprietária gere; admin gere; instituições aprovadas podem ler catálogo activo.
DROP POLICY IF EXISTS "bank product owner manage" ON public.produtos_financiamento;
CREATE POLICY "bank product owner manage"
  ON public.produtos_financiamento FOR ALL TO authenticated
  USING (
    banco_id = public.banco_do_utilizador(auth.uid())
    OR public.tem_papel(auth.uid(), 'admin')
  )
  WITH CHECK (
    banco_id = public.banco_do_utilizador(auth.uid())
    OR public.tem_papel(auth.uid(), 'admin')
  );

-- Dossier
DROP POLICY IF EXISTS "related users read dossier" ON public.dossier_pedidos;
CREATE POLICY "related users read dossier"
  ON public.dossier_pedidos FOR SELECT TO authenticated
  USING (public.giro_pode_aceder_pedido(pedido_id));
DROP POLICY IF EXISTS "trusted services write dossier" ON public.dossier_pedidos;
CREATE POLICY "trusted services write dossier"
  ON public.dossier_pedidos FOR ALL TO authenticated
  USING (public.tem_papel(auth.uid(), 'admin'))
  WITH CHECK (public.tem_papel(auth.uid(), 'admin'));

-- Log de auditoria do dossier
DROP POLICY IF EXISTS "related users read audit" ON public.giro_audit_log;
CREATE POLICY "related users read audit"
  ON public.giro_audit_log FOR SELECT TO authenticated
  USING (
    public.tem_papel(auth.uid(), 'admin')
    OR actor_user_id = auth.uid()
    OR empresa_user_id = auth.uid()
    OR banco_id = public.banco_do_utilizador(auth.uid())
  );
DROP POLICY IF EXISTS "authenticated actors insert audit" ON public.giro_audit_log;
CREATE POLICY "authenticated actors insert audit"
  ON public.giro_audit_log FOR INSERT TO authenticated
  WITH CHECK (
    actor_user_id = auth.uid()
    AND (
      public.tem_papel(auth.uid(), 'admin')
      OR banco_id = public.banco_do_utilizador(auth.uid())
      OR pedido_id IS NULL
    )
  );

-- Oferta e contrato
DROP POLICY IF EXISTS "related users manage offers" ON public.ofertas_financiamento;
CREATE POLICY "related users manage offers"
  ON public.ofertas_financiamento FOR ALL TO authenticated
  USING (
    public.tem_papel(auth.uid(), 'admin')
    OR banco_id = public.banco_do_utilizador(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.pedidos_credito p
      WHERE p.id = pedido_id AND p.user_id = auth.uid()
    )
  )
  WITH CHECK (
    public.tem_papel(auth.uid(), 'admin')
    OR banco_id = public.banco_do_utilizador(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.pedidos_credito p
      WHERE p.id = pedido_id AND p.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "related users read contracts" ON public.contratos_financiamento;
CREATE POLICY "related users read contracts"
  ON public.contratos_financiamento FOR SELECT TO authenticated
  USING (
    public.giro_pode_aceder_pedido(pedido_id)
  );

-- Tranches
DROP POLICY IF EXISTS "related users read and update tranches" ON public.desembolso_tranches;
CREATE POLICY "related users read and update tranches"
  ON public.desembolso_tranches FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.desembolsos d
      WHERE d.id = desembolso_id
        AND (
          d.beneficiario_user_id = auth.uid()
          OR d.banco_id = public.banco_do_utilizador(auth.uid())
          OR public.tem_papel(auth.uid(), 'admin')
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.desembolsos d
      WHERE d.id = desembolso_id
        AND (
          d.banco_id = public.banco_do_utilizador(auth.uid())
          OR public.tem_papel(auth.uid(), 'admin')
        )
    )
  );

-- Prestações e pagamentos
DROP POLICY IF EXISTS "related users read installments" ON public.prestacoes;
CREATE POLICY "related users read installments"
  ON public.prestacoes FOR SELECT TO authenticated
  USING (
    pme_user_id = auth.uid()
    OR banco_id = public.banco_do_utilizador(auth.uid())
    OR public.tem_papel(auth.uid(), 'admin')
  );
DROP POLICY IF EXISTS "institution manages installments" ON public.prestacoes;
CREATE POLICY "institution manages installments"
  ON public.prestacoes FOR INSERT TO authenticated
  WITH CHECK (
    banco_id = public.banco_do_utilizador(auth.uid())
    OR public.tem_papel(auth.uid(), 'admin')
  );

DROP POLICY IF EXISTS "related users manage installment payments" ON public.pagamentos_prestacoes;
CREATE POLICY "related users manage installment payments"
  ON public.pagamentos_prestacoes FOR ALL TO authenticated
  USING (
    submetido_por = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.prestacoes p
      WHERE p.id = prestacao_id
        AND (p.pme_user_id = auth.uid() OR p.banco_id = public.banco_do_utilizador(auth.uid()))
    )
    OR public.tem_papel(auth.uid(), 'admin')
  )
  WITH CHECK (
    submetido_por = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.prestacoes p
      WHERE p.id = prestacao_id
        AND (p.pme_user_id = auth.uid() OR p.banco_id = public.banco_do_utilizador(auth.uid()))
    )
    OR public.tem_papel(auth.uid(), 'admin')
  );

-- Reconciliação
DROP POLICY IF EXISTS "related users read reconciliation" ON public.reconciliacao_importacoes;
CREATE POLICY "related users read reconciliation"
  ON public.reconciliacao_importacoes FOR ALL TO authenticated
  USING (
    importado_por = auth.uid()
    OR banco_id = public.banco_do_utilizador(auth.uid())
    OR empresa_user_id = auth.uid()
    OR public.tem_papel(auth.uid(), 'admin')
  )
  WITH CHECK (
    importado_por = auth.uid()
    OR banco_id = public.banco_do_utilizador(auth.uid())
    OR empresa_user_id = auth.uid()
    OR public.tem_papel(auth.uid(), 'admin')
  );

DROP POLICY IF EXISTS "related users reconcile movements" ON public.reconciliacao_movimentos;
CREATE POLICY "related users reconcile movements"
  ON public.reconciliacao_movimentos FOR ALL TO authenticated
  USING (
    banco_id = public.banco_do_utilizador(auth.uid())
    OR empresa_user_id = auth.uid()
    OR public.tem_papel(auth.uid(), 'admin')
  )
  WITH CHECK (
    banco_id = public.banco_do_utilizador(auth.uid())
    OR empresa_user_id = auth.uid()
    OR public.tem_papel(auth.uid(), 'admin')
  );

DROP POLICY IF EXISTS "related users reconcile suggestions" ON public.reconciliacao_sugestoes;
CREATE POLICY "related users reconcile suggestions"
  ON public.reconciliacao_sugestoes FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.reconciliacao_movimentos m
      WHERE m.id = movimento_id
        AND (
          m.banco_id = public.banco_do_utilizador(auth.uid())
          OR m.empresa_user_id = auth.uid()
          OR public.tem_papel(auth.uid(), 'admin')
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.reconciliacao_movimentos m
      WHERE m.id = movimento_id
        AND (
          m.banco_id = public.banco_do_utilizador(auth.uid())
          OR m.empresa_user_id = auth.uid()
          OR public.tem_papel(auth.uid(), 'admin')
        )
    )
  );

-- Comissões
DROP POLICY IF EXISTS "institutions and admins read commissions" ON public.comissoes_configuracao;
CREATE POLICY "institutions and admins read commissions"
  ON public.comissoes_configuracao FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.produtos_financiamento p
      WHERE p.id = produto_id
        AND (p.banco_id = public.banco_do_utilizador(auth.uid()) OR public.tem_papel(auth.uid(), 'admin'))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.produtos_financiamento p
      WHERE p.id = produto_id
        AND (p.banco_id = public.banco_do_utilizador(auth.uid()) OR public.tem_papel(auth.uid(), 'admin'))
    )
  );

DROP POLICY IF EXISTS "related users read commission records" ON public.comissoes_desembolso;
CREATE POLICY "related users read commission records"
  ON public.comissoes_desembolso FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.desembolsos d
      WHERE d.id = desembolso_id
        AND (
          d.banco_id = public.banco_do_utilizador(auth.uid())
          OR d.beneficiario_user_id = auth.uid()
          OR public.tem_papel(auth.uid(), 'admin')
        )
    )
  );

-- Feature flags: apenas admin
DROP POLICY IF EXISTS "admins manage feature flags" ON public.giro_feature_flags;
CREATE POLICY "admins manage feature flags"
  ON public.giro_feature_flags FOR ALL TO authenticated
  USING (public.tem_papel(auth.uid(), 'admin'))
  WITH CHECK (public.tem_papel(auth.uid(), 'admin'));

COMMIT;
