-- Secure request assignment and bank decisions before production use.

DROP POLICY IF EXISTS "users submit requests without trusted scoring" ON public.pedidos_credito;
CREATE POLICY "users submit requests without trusted scoring"
  ON public.pedidos_credito FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND (
      empresa_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.empresas e
        WHERE e.id = pedidos_credito.empresa_id AND e.user_id = auth.uid()
      )
    )
    AND (
      banco_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.bancos_parceiros b
        WHERE b.id = pedidos_credito.banco_id AND b.ativo = true
      )
    )
    AND estado = 'submetido'
    AND valor_sugerido IS NULL
    AND score_no_pedido IS NULL
    AND dossier = '{}'::jsonb
    AND notas_analista IS NULL
  );

DROP POLICY IF EXISTS "Banco insere decisoes" ON public.credito_decisoes;
CREATE POLICY "institution owners decide consented requests"
  ON public.credito_decisoes FOR INSERT TO authenticated
  WITH CHECK (
    decidido_por = auth.uid()
    AND (
      public.tem_papel(auth.uid(), 'admin')
      OR (
        public.tem_papel(auth.uid(), 'banco')
        AND banco_id = public.banco_do_utilizador(auth.uid())
        AND EXISTS (
          SELECT 1 FROM public.pedidos_credito p
          WHERE p.id = credito_decisoes.pedido_id
            AND p.banco_id = credito_decisoes.banco_id
            AND public.has_active_bank_consent(p.user_id, p.banco_id, p.id)
        )
      )
    )
  );

DROP POLICY IF EXISTS "Banco cria desembolsos" ON public.desembolsos;
CREATE POLICY "institution owners create approved disbursements"
  ON public.desembolsos FOR INSERT TO authenticated
  WITH CHECK (
    (
      public.tem_papel(auth.uid(), 'admin')
      OR (
        public.tem_papel(auth.uid(), 'banco')
        AND banco_id = public.banco_do_utilizador(auth.uid())
      )
    )
    AND EXISTS (
      SELECT 1
      FROM public.pedidos_credito p
      JOIN public.credito_decisoes d
        ON d.pedido_id = p.id
       AND d.banco_id = p.banco_id
       AND d.decisao = 'aprovado'
      WHERE p.id = desembolsos.pedido_id
        AND p.banco_id = desembolsos.banco_id
        AND p.user_id = desembolsos.beneficiario_user_id
        AND d.id = desembolsos.decisao_id
        AND public.has_active_bank_consent(p.user_id, p.banco_id, p.id)
    )
  );

DROP POLICY IF EXISTS "Banco actualiza desembolsos" ON public.desembolsos;
CREATE POLICY "institution owners update disbursement status"
  ON public.desembolsos FOR UPDATE TO authenticated
  USING (
    banco_id = public.banco_do_utilizador(auth.uid())
    OR public.tem_papel(auth.uid(), 'admin')
  )
  WITH CHECK (
    banco_id = public.banco_do_utilizador(auth.uid())
    OR public.tem_papel(auth.uid(), 'admin')
  );

REVOKE UPDATE ON public.desembolsos FROM authenticated;
GRANT UPDATE (estado, referencia, pago_em) ON public.desembolsos TO authenticated;

REVOKE INSERT ON public.credito_decisoes FROM authenticated;
REVOKE INSERT ON public.desembolsos FROM authenticated;

CREATE OR REPLACE FUNCTION public.decide_giro_credit_request(
  _pedido_id uuid,
  _decisao text,
  _observacoes text DEFAULT NULL,
  _valor_aprovado numeric DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  request_row public.pedidos_credito%ROWTYPE;
  bank_id uuid;
  decision_id uuid;
  destination_iban text;
  destination_bank text;
  approved_amount numeric;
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
    approved_amount := COALESCE(_valor_aprovado, request_row.valor_solicitado);
    IF approved_amount <= 0 OR approved_amount > request_row.valor_solicitado THEN
      RAISE EXCEPTION 'O valor aprovado deve ser maior que zero e não pode exceder o valor solicitado.';
    END IF;
  END IF;

  INSERT INTO public.credito_decisoes (
    pedido_id, banco_id, decidido_por, decisao, observacoes, valor_aprovado
  ) VALUES (
    request_row.id, bank_id, auth.uid(), _decisao,
    NULLIF(trim(_observacoes), ''),
    CASE WHEN _decisao = 'aprovado' THEN approved_amount ELSE NULL END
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
    );
  END IF;

  RETURN decision_id;
END;
$$;

REVOKE ALL ON FUNCTION public.decide_giro_credit_request(uuid, text, text, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.decide_giro_credit_request(uuid, text, text, numeric) TO authenticated;