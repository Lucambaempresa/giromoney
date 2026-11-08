-- Keep payment, financial-analysis and sharing decisions out of client control.

DROP POLICY IF EXISTS "users manage own subscription" ON public.subscriptions;
DROP POLICY IF EXISTS "users view own sub invoices" ON public.subscription_invoices;
DROP POLICY IF EXISTS "users update own sub invoices" ON public.subscription_invoices;

CREATE POLICY "users view own subscription"
  ON public.subscriptions FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "users view own sub invoices"
  ON public.subscription_invoices FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

REVOKE INSERT, UPDATE, DELETE ON public.subscriptions FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.subscription_invoices FROM authenticated;
GRANT UPDATE ON public.subscriptions TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.subscription_invoices TO authenticated;

DROP POLICY IF EXISTS "Users can insert their own transactions" ON public.transactions;
DROP POLICY IF EXISTS "Users can update their own transactions" ON public.transactions;
REVOKE INSERT, UPDATE, DELETE ON public.transactions FROM authenticated;

DROP POLICY IF EXISTS "Users can update their own wallet" ON public.buyer_wallets;
DROP POLICY IF EXISTS "Users can insert their own wallet" ON public.buyer_wallets;
REVOKE INSERT, UPDATE, DELETE ON public.buyer_wallets FROM authenticated;

DROP POLICY IF EXISTS "own saft uploads" ON public.saft_uploads;
UPDATE public.saft_uploads
SET estado = 'pendente_verificacao'
WHERE estado <> 'pendente_verificacao';

CREATE POLICY "users view own saft uploads"
  ON public.saft_uploads FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "users submit unverified saft summaries"
  ON public.saft_uploads FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND estado = 'pendente_verificacao'
    AND (
      empresa_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.empresas e
        WHERE e.id = saft_uploads.empresa_id
          AND e.user_id = auth.uid()
      )
    )
  );
REVOKE UPDATE, DELETE ON public.saft_uploads FROM authenticated;

DROP POLICY IF EXISTS "own validacoes insert" ON public.validacoes_saft;
REVOKE INSERT, UPDATE, DELETE ON public.validacoes_saft FROM authenticated;

DROP POLICY IF EXISTS "own score write" ON public.score_historico;
DROP POLICY IF EXISTS "own score update" ON public.score_historico;
REVOKE INSERT, UPDATE, DELETE ON public.score_historico FROM authenticated;

DROP POLICY IF EXISTS "own pedidos insert" ON public.pedidos_credito;
UPDATE public.pedidos_credito
SET valor_sugerido = NULL,
    score_no_pedido = NULL,
    dossier = '{}'::jsonb
WHERE valor_sugerido IS NOT NULL
   OR score_no_pedido IS NOT NULL
   OR dossier <> '{}'::jsonb;

CREATE POLICY "users submit requests without trusted scoring"
  ON public.pedidos_credito FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND (
      empresa_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.empresas e
        WHERE e.id = pedidos_credito.empresa_id
          AND e.user_id = auth.uid()
      )
    )
    AND banco_id IS NULL
    AND estado = 'submetido'
    AND valor_sugerido IS NULL
    AND score_no_pedido IS NULL
    AND dossier = '{}'::jsonb
    AND notas_analista IS NULL
  );
ALTER TABLE public.pedidos_credito
  ADD CONSTRAINT pedidos_credito_positive_requested_amount
  CHECK (valor_solicitado > 0) NOT VALID;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'documentos-adicionais',
  'documentos-adicionais',
  false,
  10485760,
  ARRAY[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'application/xml',
    'text/xml',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'text/csv'
  ]::text[]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 10485760,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'saft',
  'saft',
  false,
  52428800,
  ARRAY['application/xml', 'text/xml']::text[]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 52428800,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE OR REPLACE FUNCTION public.banco_do_utilizador(_user_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id
  FROM public.bancos_parceiros
  WHERE owner_user_id = _user_id
    AND ativo = true
  LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.has_active_bank_consent(
  _user_id uuid,
  _bank_id uuid,
  _request_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT granted
    FROM public.consent_events
    WHERE user_id = _user_id
      AND consent_type = 'bank_share'
      AND bank_id = _bank_id
      AND request_id = _request_id
      AND (
        _user_id = auth.uid()
        OR _bank_id = public.banco_do_utilizador(auth.uid())
      )
    ORDER BY created_at DESC, id DESC
    LIMIT 1
  ), false)
$$;

REVOKE ALL ON FUNCTION public.has_active_bank_consent(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_active_bank_consent(uuid, uuid, uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Admin e banco veem documentos" ON public.documentos_adicionais;
DROP POLICY IF EXISTS "Dono gere documentos" ON public.documentos_adicionais;
CREATE POLICY "owners manage their additional documents"
  ON public.documentos_adicionais FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid()
    AND (
      empresa_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.empresas e
        WHERE e.id = documentos_adicionais.empresa_id
          AND e.user_id = auth.uid()
      )
    )
  );
CREATE POLICY "admin and consented bank view documents"
  ON public.documentos_adicionais FOR SELECT TO authenticated
  USING (
    public.tem_papel(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1
      FROM public.pedidos_credito p
      WHERE p.user_id = documentos_adicionais.user_id
        AND p.banco_id = public.banco_do_utilizador(auth.uid())
        AND public.has_active_bank_consent(p.user_id, p.banco_id, p.id)
    )
  );

CREATE OR REPLACE FUNCTION public.bank_can_view_additional_document(_file_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.documentos_adicionais d
    JOIN public.pedidos_credito p ON p.user_id = d.user_id
    WHERE d.file_path = _file_path
      AND p.banco_id = public.banco_do_utilizador(auth.uid())
      AND public.has_active_bank_consent(p.user_id, p.banco_id, p.id)
  )
$$;

REVOKE ALL ON FUNCTION public.bank_can_view_additional_document(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bank_can_view_additional_document(text) TO authenticated, service_role;

DROP POLICY IF EXISTS "Consented banks can read shared additional documents" ON storage.objects;
CREATE POLICY "Consented banks can read shared additional documents"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'documentos-adicionais'
    AND public.bank_can_view_additional_document(name)
  );

REVOKE ALL ON FUNCTION public.lookup_profile_by_faktura_id(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lookup_profile_by_faktura_id(text) TO service_role;
