-- Proposta: mantém public.decide_giro_credit_request(uuid, text, text, numeric)
-- intacta, acrescenta uma sobrecarga de compatibilidade de 7 argumentos e
-- expõe as novas condições contratuais por uma RPC v2.
-- Executa a migração antes de publicar o cliente que chama a RPC v2.

ALTER TABLE public.credito_decisoes
  ADD COLUMN IF NOT EXISTS taxa_juro_periodo text;

ALTER TABLE public.credito_decisoes
  DROP CONSTRAINT IF EXISTS credito_decisoes_taxa_juro_periodo_check;
ALTER TABLE public.credito_decisoes
  ADD CONSTRAINT credito_decisoes_taxa_juro_periodo_check
  CHECK (taxa_juro_periodo IS NULL OR taxa_juro_periodo IN ('mensal', 'anual', 'flat', 'outro', 'sem_juros'));

CREATE OR REPLACE FUNCTION public.decide_giro_credit_request_v2(
  _pedido_id uuid,
  _decisao text,
  _observacoes text DEFAULT NULL,
  _valor_aprovado numeric DEFAULT NULL,
  _prazo_meses integer DEFAULT NULL,
  _taxa_juro numeric DEFAULT NULL,
  _taxa_juro_periodo text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  request_row public.pedidos_credito%ROWTYPE;
  bank_id uuid;
  decision_id uuid;
  destination_iban text;
  destination_bank text;
  approved_amount numeric;
  documentation_complete boolean;
  generated_reference text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sessão autenticada obrigatória.';
  END IF;
  IF _decisao NOT IN ('aprovado', 'rejeitado', 'mais_info') THEN
    RAISE EXCEPTION 'Decisão inválida.';
  END IF;

  SELECT * INTO request_row
  FROM public.pedidos_credito
  WHERE id = _pedido_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido não encontrado.';
  END IF;
  IF request_row.estado NOT IN ('submetido', 'mais_info') THEN
    RAISE EXCEPTION 'Este pedido já tem uma decisão final.';
  END IF;

  IF public.tem_papel(auth.uid(), 'admin') THEN
    bank_id := request_row.banco_id;
  ELSE
    IF NOT public.tem_papel(auth.uid(), 'banco') THEN
      RAISE EXCEPTION 'Só um financiador associado pode decidir este pedido.';
    END IF;
    bank_id := public.banco_do_utilizador(auth.uid());
    IF bank_id IS NULL OR request_row.banco_id IS DISTINCT FROM bank_id THEN
      RAISE EXCEPTION 'Este pedido não está dirigido ao teu financiador.';
    END IF;
    IF NOT public.has_active_bank_consent(request_row.user_id, bank_id, request_row.id) THEN
      RAISE EXCEPTION 'A empresa não autorizou a partilha deste pedido.';
    END IF;
  END IF;
  IF bank_id IS NULL THEN
    RAISE EXCEPTION 'O pedido não tem financiador associado.';
  END IF;

  IF _decisao = 'aprovado' THEN
    IF to_regprocedure('public.financiador_documentacao_completa(uuid)') IS NOT NULL THEN
      EXECUTE 'SELECT public.financiador_documentacao_completa($1)'
        INTO documentation_complete
        USING bank_id;
      IF NOT COALESCE(documentation_complete, false) THEN
        RAISE EXCEPTION 'Financiamento bloqueado: a licença e todos os documentos obrigatórios têm de estar aceites e válidos.';
      END IF;
    END IF;

    approved_amount := COALESCE(_valor_aprovado, request_row.valor_solicitado);
    IF approved_amount <= 0 OR approved_amount > request_row.valor_solicitado THEN
      RAISE EXCEPTION 'O valor aprovado deve ser maior que zero e não pode exceder o valor solicitado.';
    END IF;
    IF _prazo_meses IS NULL OR _prazo_meses < 1 OR _prazo_meses > 600 THEN
      RAISE EXCEPTION 'Indica o prazo contratual em meses, entre 1 e 600.';
    END IF;
    IF _taxa_juro IS NULL
       OR _taxa_juro < 0
       OR _taxa_juro_periodo IS NULL
       OR _taxa_juro_periodo NOT IN ('mensal', 'anual', 'flat', 'outro', 'sem_juros') THEN
      RAISE EXCEPTION 'Indica a taxa e a periodicidade exactamente como constam do contrato.';
    END IF;
    IF _taxa_juro_periodo = 'sem_juros' AND _taxa_juro <> 0 THEN
      RAISE EXCEPTION 'A taxa tem de ser zero quando o contrato não prevê juros.';
    END IF;
  END IF;

  INSERT INTO public.credito_decisoes (
    pedido_id, banco_id, decidido_por, decisao, observacoes, valor_aprovado,
    prazo_meses, taxa_juro, taxa_juro_periodo
  ) VALUES (
    request_row.id, bank_id, auth.uid(), _decisao,
    NULLIF(trim(_observacoes), ''),
    CASE WHEN _decisao = 'aprovado' THEN approved_amount ELSE NULL END,
    CASE WHEN _decisao = 'aprovado' THEN _prazo_meses ELSE NULL END,
    CASE WHEN _decisao = 'aprovado' THEN _taxa_juro ELSE NULL END,
    CASE WHEN _decisao = 'aprovado' THEN _taxa_juro_periodo ELSE NULL END
  ) RETURNING id INTO decision_id;

  IF _decisao = 'aprovado' THEN
    SELECT iban, banco INTO destination_iban, destination_bank
    FROM public.empresas
    WHERE user_id = request_row.user_id
    LIMIT 1;

    INSERT INTO public.desembolsos (
      pedido_id, decisao_id, banco_id, beneficiario_user_id,
      iban_destino, banco_destino, valor, estado
    ) VALUES (
      request_row.id, decision_id, bank_id, request_row.user_id,
      destination_iban, destination_bank, approved_amount, 'pendente'
    ) RETURNING id INTO disbursement_id;

    IF to_regprocedure('public.gerar_referencia_financiamento(uuid)') IS NOT NULL THEN
      EXECUTE 'SELECT public.gerar_referencia_financiamento($1)'
        INTO generated_reference
        USING disbursement_id;
    END IF;
  END IF;
  RETURN decision_id;
END;
$$;

REVOKE ALL ON FUNCTION public.decide_giro_credit_request_v2(uuid, text, text, numeric, integer, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_giro_credit_request_v2(uuid, text, text, numeric, integer, numeric, text) TO authenticated;

-- Compatibilidade temporária com versões do cliente que ainda chamam o nome
-- antigo enviando as sete condições contratuais.
CREATE OR REPLACE FUNCTION public.decide_giro_credit_request(
  _pedido_id uuid,
  _decisao text,
  _observacoes text,
  _valor_aprovado numeric,
  _prazo_meses integer,
  _taxa_juro numeric,
  _taxa_juro_periodo text
)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.decide_giro_credit_request_v2(
    _pedido_id,
    _decisao,
    _observacoes,
    _valor_aprovado,
    _prazo_meses,
    _taxa_juro,
    _taxa_juro_periodo
  );
$$;

REVOKE ALL ON FUNCTION public.decide_giro_credit_request(uuid, text, text, numeric, integer, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_giro_credit_request(uuid, text, text, numeric, integer, numeric, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.log_decisao_evento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  empresa_user uuid;
BEGIN
  SELECT user_id INTO empresa_user
  FROM public.pedidos_credito
  WHERE id = NEW.pedido_id;

  INSERT INTO public.papel_eventos (tipo, actor_user_id, pedido_id, banco_id, empresa_user_id, payload)
  VALUES (
    'decisao_credito', NEW.decidido_por, NEW.pedido_id, NEW.banco_id, empresa_user,
    jsonb_build_object(
      'decisao', NEW.decisao,
      'valor_aprovado', NEW.valor_aprovado,
      'prazo_meses', NEW.prazo_meses,
      'taxa_juro', NEW.taxa_juro,
      'taxa_juro_periodo', NEW.taxa_juro_periodo,
      'observacoes', NEW.observacoes
    )
  );

  UPDATE public.pedidos_credito
  SET estado = CASE NEW.decisao
      WHEN 'aprovado' THEN 'aprovado'
      WHEN 'rejeitado' THEN 'rejeitado'
      ELSE 'mais_info'
    END,
    notas_analista = COALESCE(NEW.observacoes, notas_analista)
  WHERE id = NEW.pedido_id;

  INSERT INTO public.notifications (user_id, type, title, message)
  VALUES (
    empresa_user,
    CASE NEW.decisao WHEN 'aprovado' THEN 'success' WHEN 'rejeitado' THEN 'error' ELSE 'info' END,
    'Decisão sobre o teu pedido de crédito',
    'O financiador registou uma decisão: ' || NEW.decisao
      || CASE WHEN NEW.decisao = 'aprovado'
          THEN '. Prazo contratual: ' || NEW.prazo_meses || ' meses. Consulta as condições do contrato e o calendário de prestações.'
          ELSE COALESCE('. ' || NEW.observacoes, '')
        END
  );
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.reembolso_parcelas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  desembolso_id uuid NOT NULL REFERENCES public.desembolsos(id) ON DELETE RESTRICT,
  numero_parcela integer NOT NULL CHECK (numero_parcela > 0),
  data_vencimento date NOT NULL,
  valor_capital numeric(15,2) NOT NULL CHECK (valor_capital >= 0),
  valor_juros numeric(15,2) NOT NULL CHECK (valor_juros >= 0),
  valor_total numeric(15,2) NOT NULL CHECK (valor_total > 0 AND valor_total = valor_capital + valor_juros),
  estado text NOT NULL DEFAULT 'pendente' CHECK (estado IN ('pendente', 'em_validacao', 'paga')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (desembolso_id, numero_parcela)
);

CREATE TABLE IF NOT EXISTS public.reembolso_pagamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parcela_id uuid NOT NULL REFERENCES public.reembolso_parcelas(id) ON DELETE RESTRICT,
  submetido_por uuid NOT NULL REFERENCES auth.users(id),
  valor numeric(15,2) NOT NULL CHECK (valor > 0),
  comprovativo_path text NOT NULL,
  estado text NOT NULL DEFAULT 'aguarda_validacao' CHECK (estado IN ('aguarda_validacao', 'confirmado', 'rejeitado')),
  notas_tomador text,
  notas_financiador text,
  validado_por uuid REFERENCES auth.users(id),
  validado_em timestamptz,
  submetido_em timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (estado = 'aguarda_validacao' AND validado_por IS NULL AND validado_em IS NULL)
    OR (estado IN ('confirmado', 'rejeitado') AND validado_por IS NOT NULL AND validado_em IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_reembolso_parcelas_desembolso
  ON public.reembolso_parcelas (desembolso_id, numero_parcela);
CREATE INDEX IF NOT EXISTS idx_reembolso_pagamentos_parcela
  ON public.reembolso_pagamentos (parcela_id, estado);
CREATE INDEX IF NOT EXISTS idx_reembolso_pagamentos_comprovativo
  ON public.reembolso_pagamentos (comprovativo_path);

ALTER TABLE public.reembolso_parcelas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reembolso_pagamentos ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.reembolso_parcelas, public.reembolso_pagamentos TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.reembolso_parcelas, public.reembolso_pagamentos FROM authenticated;
GRANT ALL ON public.reembolso_parcelas, public.reembolso_pagamentos TO service_role;

CREATE POLICY "Participants can view repayment schedule"
  ON public.reembolso_parcelas FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.desembolsos d
      WHERE d.id = reembolso_parcelas.desembolso_id
        AND (
          d.beneficiario_user_id = auth.uid()
          OR d.banco_id = public.banco_do_utilizador(auth.uid())
          OR public.tem_papel(auth.uid(), 'admin')
        )
    )
  );

CREATE POLICY "Participants can view repayment submissions"
  ON public.reembolso_pagamentos FOR SELECT TO authenticated
  USING (
    submetido_por = auth.uid()
    OR public.tem_papel(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1
      FROM public.reembolso_parcelas p
      JOIN public.desembolsos d ON d.id = p.desembolso_id
      WHERE p.id = reembolso_pagamentos.parcela_id
        AND (d.beneficiario_user_id = auth.uid() OR d.banco_id = public.banco_do_utilizador(auth.uid()))
    )
  );

CREATE OR REPLACE FUNCTION public.can_view_reembolso_comprovativo(_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.reembolso_pagamentos rp
    JOIN public.reembolso_parcelas p ON p.id = rp.parcela_id
    JOIN public.desembolsos d ON d.id = p.desembolso_id
    WHERE rp.comprovativo_path = _path
      AND (
        d.banco_id = public.banco_do_utilizador(auth.uid())
        OR public.tem_papel(auth.uid(), 'admin')
      )
  );
$$;
REVOKE ALL ON FUNCTION public.can_view_reembolso_comprovativo(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_view_reembolso_comprovativo(text) TO authenticated;

CREATE POLICY "Financier can read repayment proofs"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'documentos-adicionais'
    AND public.can_view_reembolso_comprovativo(name)
  );

DROP POLICY IF EXISTS "docs adicionais dono delete" ON storage.objects;
CREATE POLICY "docs adicionais dono delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'documentos-adicionais'
    AND auth.uid()::text = (storage.foldername(name))[1]
    AND NOT EXISTS (
      SELECT 1 FROM public.reembolso_pagamentos rp
      WHERE rp.comprovativo_path = storage.objects.name
    )
  );

CREATE OR REPLACE FUNCTION public.registar_cronograma_reembolso(_desembolso_id uuid, _parcelas jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  actor uuid := auth.uid();
  disbursement_row public.desembolsos%ROWTYPE;
  parcela_input jsonb;
  parcela_numero integer := 0;
  parcela_count integer := 0;
  capital numeric(15,2);
  juros numeric(15,2);
  vencimento date;
  vencimento_anterior date;
  total numeric(15,2);
  capital_total numeric(15,2) := 0;
  has_payments boolean;
BEGIN
  IF actor IS NULL OR jsonb_typeof(_parcelas) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Sessão autenticada e calendário válido são obrigatórios.';
  END IF;
  IF jsonb_array_length(_parcelas) < 1 OR jsonb_array_length(_parcelas) > 600 THEN
    RAISE EXCEPTION 'O calendário deve ter entre 1 e 600 prestações.';
  END IF;

  SELECT * INTO disbursement_row
  FROM public.desembolsos
  WHERE id = _desembolso_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Desembolso não encontrado.';
  END IF;
  IF NOT (
    public.tem_papel(actor, 'admin')
    OR (
      public.tem_papel(actor, 'banco')
      AND disbursement_row.banco_id = public.banco_do_utilizador(actor)
    )
  ) THEN
    RAISE EXCEPTION 'Só o financiador associado pode registar o calendário.';
  END IF;
  IF disbursement_row.pago_em IS NULL THEN
    RAISE EXCEPTION 'Regista primeiro o desembolso real para criar o calendário de reembolso.';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.reembolso_pagamentos rp
    JOIN public.reembolso_parcelas p ON p.id = rp.parcela_id
    WHERE p.desembolso_id = _desembolso_id
  ) INTO has_payments;
  IF has_payments THEN
    RAISE EXCEPTION 'O calendário não pode ser alterado depois de existir um comprovativo de reembolso.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.reembolso_parcelas
    WHERE desembolso_id = _desembolso_id
  ) THEN
    RAISE EXCEPTION 'Este desembolso já tem um calendário. Para o alterar, regista primeiro a alteração contratual fora do Giro.';
  END IF;

  FOR parcela_input IN SELECT value FROM jsonb_array_elements(_parcelas)
  LOOP
    parcela_numero := parcela_numero + 1;
    capital := NULLIF(parcela_input->>'valor_capital', '')::numeric;
    juros := NULLIF(parcela_input->>'valor_juros', '')::numeric;
    vencimento := NULLIF(parcela_input->>'data_vencimento', '')::date;
    IF capital IS NULL OR juros IS NULL OR vencimento IS NULL OR capital < 0 OR juros < 0 THEN
      RAISE EXCEPTION 'Indica data, capital e juros válidos na prestação %.', parcela_numero;
    END IF;
    total := round(capital + juros, 2);
    IF total <= 0 OR vencimento < disbursement_row.pago_em::date THEN
      RAISE EXCEPTION 'A prestação % deve ter valor positivo e vencer depois do desembolso.', parcela_numero;
    END IF;
    IF vencimento_anterior IS NOT NULL AND vencimento < vencimento_anterior THEN
      RAISE EXCEPTION 'As datas das prestações têm de estar por ordem crescente.';
    END IF;
    vencimento_anterior := vencimento;
    capital_total := capital_total + capital;
    INSERT INTO public.reembolso_parcelas (
      desembolso_id, numero_parcela, data_vencimento,
      valor_capital, valor_juros, valor_total
    ) VALUES (
      _desembolso_id, parcela_numero, vencimento, capital, juros, total
    );
    parcela_count := parcela_count + 1;
  END LOOP;

  IF round(capital_total, 2) <> round(disbursement_row.valor, 2) THEN
    RAISE EXCEPTION 'A soma do capital das prestações (%) tem de igualar o desembolso (%).', capital_total, disbursement_row.valor;
  END IF;
  INSERT INTO public.papel_eventos (tipo, actor_user_id, pedido_id, banco_id, empresa_user_id, payload)
  VALUES (
    'reembolso_cronograma_registado', actor, disbursement_row.pedido_id,
    disbursement_row.banco_id, disbursement_row.beneficiario_user_id,
    jsonb_build_object('desembolso_id', _desembolso_id, 'numero_prestacoes', parcela_count, 'capital', capital_total)
  );
  RETURN parcela_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.submeter_comprovativo_reembolso(
  _parcela_id uuid,
  _pagamento_id uuid,
  _valor numeric,
  _comprovativo_path text,
  _notas text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage, pg_temp
AS $$
DECLARE
  actor uuid := auth.uid();
  disbursement_row public.desembolsos%ROWTYPE;
  installment_row public.reembolso_parcelas%ROWTYPE;
  committed_amount numeric(15,2);
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'Sessão autenticada obrigatória.';
  END IF;
  SELECT d, p INTO disbursement_row, installment_row
  FROM public.desembolsos d
  JOIN public.reembolso_parcelas p ON p.desembolso_id = d.id
  WHERE p.id = _parcela_id
    AND d.beneficiario_user_id = actor
  FOR UPDATE OF d, p;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Prestação não encontrada para a tua conta.';
  END IF;
  IF disbursement_row.pago_em IS NULL OR installment_row.estado = 'paga' THEN
    RAISE EXCEPTION 'Esta prestação não aceita novos pagamentos.';
  END IF;
  IF _valor IS NULL OR _valor <= 0 OR _pagamento_id IS NULL
     OR _comprovativo_path IS NULL OR length(_comprovativo_path) > 512
     OR split_part(_comprovativo_path, '/', 1) <> actor::text
     OR split_part(_comprovativo_path, '/', 2) <> 'reembolsos'
     OR split_part(_comprovativo_path, '/', 3) <> _pagamento_id::text
     OR lower(_comprovativo_path) !~ '\.(pdf|jpg|jpeg|png)$' THEN
    RAISE EXCEPTION 'Indica um valor positivo e um comprovativo carregado na tua pasta segura.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM storage.objects
    WHERE bucket_id = 'documentos-adicionais'
      AND name = _comprovativo_path
      AND metadata->>'mimetype' IN ('application/pdf', 'image/jpeg', 'image/png')
  ) THEN
    RAISE EXCEPTION 'Carrega um comprovativo PDF, JPG ou PNG na tua pasta segura.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.reembolso_pagamentos
    WHERE parcela_id = _parcela_id
      AND estado = 'aguarda_validacao'
  ) THEN
    RAISE EXCEPTION 'Já existe um comprovativo por validar para esta prestação.';
  END IF;
  SELECT COALESCE(sum(valor), 0) INTO committed_amount
  FROM public.reembolso_pagamentos
  WHERE parcela_id = _parcela_id
    AND estado IN ('aguarda_validacao', 'confirmado');
  IF committed_amount + _valor > installment_row.valor_total THEN
    RAISE EXCEPTION 'O pagamento excede o saldo desta prestação.';
  END IF;

  INSERT INTO public.reembolso_pagamentos (
    id, parcela_id, submetido_por, valor, comprovativo_path, notas_tomador
  ) VALUES (
    _pagamento_id, _parcela_id, actor, round(_valor, 2), _comprovativo_path,
    NULLIF(trim(_notas), '')
  );
  UPDATE public.reembolso_parcelas SET estado = 'em_validacao' WHERE id = _parcela_id;
  INSERT INTO public.papel_eventos (tipo, actor_user_id, pedido_id, banco_id, empresa_user_id, payload)
  VALUES (
    'reembolso_comprovativo_submetido', actor, disbursement_row.pedido_id,
    disbursement_row.banco_id, actor,
    jsonb_build_object('desembolso_id', disbursement_row.id, 'parcela_id', _parcela_id, 'valor', round(_valor, 2))
  );
  INSERT INTO public.notifications (user_id, type, title, message)
  SELECT owner_user_id, 'info', 'Comprovativo de reembolso recebido',
    'Foi enviado um comprovativo para validação da prestação ' || installment_row.numero_parcela || '.'
  FROM public.bancos_parceiros
  WHERE id = disbursement_row.banco_id
    AND owner_user_id IS NOT NULL;
  RETURN _pagamento_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.validar_comprovativo_reembolso(
  _pagamento_id uuid,
  _decisao text,
  _notas text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  actor uuid := auth.uid();
  disbursement_row public.desembolsos%ROWTYPE;
  installment_row public.reembolso_parcelas%ROWTYPE;
  payment_row public.reembolso_pagamentos%ROWTYPE;
  confirmed_amount numeric(15,2);
BEGIN
  IF actor IS NULL OR _decisao IS NULL OR _decisao NOT IN ('confirmado', 'rejeitado') THEN
    RAISE EXCEPTION 'Decisão de comprovativo inválida.';
  END IF;
  SELECT d, p, rp INTO disbursement_row, installment_row, payment_row
  FROM public.reembolso_pagamentos rp
  JOIN public.reembolso_parcelas p ON p.id = rp.parcela_id
  JOIN public.desembolsos d ON d.id = p.desembolso_id
  WHERE rp.id = _pagamento_id
  FOR UPDATE OF d, p, rp;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Comprovativo de reembolso não encontrado.';
  END IF;
  IF NOT (
    public.tem_papel(actor, 'admin')
    OR (
      public.tem_papel(actor, 'banco')
      AND disbursement_row.banco_id = public.banco_do_utilizador(actor)
    )
  ) THEN
    RAISE EXCEPTION 'Só o financiador associado pode validar este comprovativo.';
  END IF;
  IF payment_row.estado <> 'aguarda_validacao' THEN
    RAISE EXCEPTION 'Este comprovativo já foi revisto.';
  END IF;
  IF _decisao = 'rejeitado' AND NULLIF(trim(_notas), '') IS NULL THEN
    RAISE EXCEPTION 'Indica o motivo da rejeição para o tomador saber como resolver.';
  END IF;

  UPDATE public.reembolso_pagamentos
  SET estado = _decisao,
      notas_financiador = NULLIF(trim(_notas), ''),
      validado_por = actor,
      validado_em = now()
  WHERE id = _pagamento_id;

  IF _decisao = 'confirmado' THEN
    SELECT COALESCE(sum(valor), 0) INTO confirmed_amount
    FROM public.reembolso_pagamentos
    WHERE parcela_id = installment_row.id
      AND estado = 'confirmado';
    IF confirmed_amount > installment_row.valor_total THEN
      RAISE EXCEPTION 'O total confirmado excede o valor da prestação.';
    END IF;
    UPDATE public.reembolso_parcelas
    SET estado = CASE WHEN confirmed_amount = installment_row.valor_total THEN 'paga' ELSE 'pendente' END
    WHERE id = installment_row.id;
  ELSE
    UPDATE public.reembolso_parcelas SET estado = 'pendente' WHERE id = installment_row.id;
  END IF;

  INSERT INTO public.papel_eventos (tipo, actor_user_id, pedido_id, banco_id, empresa_user_id, payload)
  VALUES (
    'reembolso_' || _decisao, actor, disbursement_row.pedido_id,
    disbursement_row.banco_id, disbursement_row.beneficiario_user_id,
    jsonb_build_object(
      'desembolso_id', disbursement_row.id,
      'parcela_id', installment_row.id,
      'pagamento_id', payment_row.id,
      'valor', payment_row.valor,
      'notas', NULLIF(trim(_notas), '')
    )
  );
  INSERT INTO public.notifications (user_id, type, title, message)
  VALUES (
    disbursement_row.beneficiario_user_id,
    CASE _decisao WHEN 'confirmado' THEN 'success' ELSE 'error' END,
    CASE _decisao WHEN 'confirmado' THEN 'Reembolso confirmado' ELSE 'Comprovativo rejeitado' END,
    CASE _decisao
      WHEN 'confirmado' THEN 'O financiador confirmou o pagamento da prestação ' || installment_row.numero_parcela || '.'
      ELSE 'O financiador rejeitou o comprovativo da prestação ' || installment_row.numero_parcela
        || COALESCE('. ' || NULLIF(trim(_notas), ''), '')
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.registar_cronograma_reembolso(uuid, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submeter_comprovativo_reembolso(uuid, uuid, numeric, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validar_comprovativo_reembolso(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.registar_cronograma_reembolso(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submeter_comprovativo_reembolso(uuid, uuid, numeric, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.validar_comprovativo_reembolso(uuid, text, text) TO authenticated;
