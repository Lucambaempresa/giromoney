CREATE OR REPLACE FUNCTION public.issue_agt_document(_empresa_id uuid, _document jsonb, _items jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  actor uuid := auth.uid();
  company_row public.empresas%ROWTYPE;
  client_row public.clientes%ROWTYPE;
  item_input jsonb;
  product_row public.produtos%ROWTYPE;
  normalized_items jsonb := '[]'::jsonb;
  source_items jsonb;
  line_items jsonb;
  item_count integer := 0;
  item_index integer;
  doc_type text := _document->>'tipo';
  series text;
  doc_number text;
  atcud text;
  previous_hash text := '0';
  hash_doc text;
  hash_extract text;
  signed_data text;
  issued_at timestamptz := clock_timestamp();
  issued_local text;
  doc_date date := (_document->>'data_emissao')::date;
  due_date date := (_document->>'data_vencimento')::date;
  subtotal numeric(15,2) := 0;
  vat_total numeric(15,2) := 0;
  gross_total numeric(15,2) := 0;
  quantity numeric(15,3);
  discount_rate numeric(5,2);
  net_line numeric(15,2);
  vat_line numeric(15,2);
  gross_line numeric(15,2);
  unit_price numeric(15,2);
  vat_rate numeric(5,2);
  discount_value numeric(15,2);
  global_discount_rate numeric(5,2) := COALESCE(NULLIF(_document->>'desconto_global', '')::numeric, 0);
  global_discount_value numeric(15,2) := 0;
  nif_client text;
  qr_payload text;
  invoice_id uuid;
  source_row public.faturas%ROWTYPE;
  converting_proforma boolean := NULLIF(_document->>'proforma_id', '') IS NOT NULL;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'Sessão autenticada obrigatória.';
  END IF;
  IF jsonb_typeof(_document) IS DISTINCT FROM 'object'
     OR jsonb_typeof(_items) IS DISTINCT FROM 'array'
     OR (jsonb_array_length(_items) = 0 AND NOT converting_proforma) THEN
    RAISE EXCEPTION 'Indica os dados do documento e pelo menos uma linha.';
  END IF;
  IF doc_type IS NULL OR doc_type NOT IN (
    'fatura', 'fatura-recibo', 'recibo', 'nota-credito', 'nota-debito',
    'fatura-global', 'fatura-generica', 'auto-faturacao', 'guia-remessa',
    'proforma', 'orcamento'
  ) THEN
    RAISE EXCEPTION 'Tipo de documento não suportado.';
  END IF;
  IF doc_date IS NULL OR due_date IS NULL OR due_date < doc_date THEN
    RAISE EXCEPTION 'As datas do documento são inválidas.';
  END IF;
  IF global_discount_rate < 0 OR global_discount_rate > 100 THEN
    RAISE EXCEPTION 'O desconto global deve estar entre 0 e 100%%.';
  END IF;
  IF converting_proforma AND doc_type <> 'fatura' THEN
    RAISE EXCEPTION 'Uma proforma só pode ser convertida numa fatura.';
  END IF;
  IF doc_type = 'guia-remessa'
     AND (
       NULLIF(trim(_document->>'guia_morada_carga'), '') IS NULL
       OR NULLIF(trim(_document->>'guia_morada_descarga'), '') IS NULL
       OR NULLIF(trim(_document->>'guia_matricula_viatura'), '') IS NULL
       OR NULLIF(_document->>'guia_data_transporte', '') IS NULL
     ) THEN
    RAISE EXCEPTION 'Indica as moradas de carga e descarga, a matrícula e a data do transporte.';
  END IF;
  IF doc_type = 'fatura-global'
     AND (
       NULLIF(_document->>'periodo_global_inicio', '') IS NULL
       OR NULLIF(_document->>'periodo_global_fim', '') IS NULL
     ) THEN
    RAISE EXCEPTION 'Indica o início e o fim do período da fatura global.';
  END IF;
  IF NULLIF(_document->>'periodo_global_inicio', '') IS NOT NULL
     AND NULLIF(_document->>'periodo_global_fim', '') IS NOT NULL
     AND (_document->>'periodo_global_fim')::date < (_document->>'periodo_global_inicio')::date THEN
    RAISE EXCEPTION 'O fim do período não pode ser anterior ao início.';
  END IF;

  SELECT * INTO company_row
  FROM public.empresas
  WHERE id = _empresa_id AND user_id = actor;
  IF NOT FOUND OR NULLIF(trim(company_row.nome), '') IS NULL
     OR company_row.nif !~ '^[0-9]{9,14}$' THEN
    RAISE EXCEPTION 'Regista o nome e um NIF válido da empresa antes de emitir.';
  END IF;

  SELECT * INTO client_row
  FROM public.clientes
  WHERE id = (_document->>'cliente_id')::uuid
    AND user_id = actor;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'O adquirente não pertence à tua conta.';
  END IF;
  nif_client := CASE
    WHEN client_row.nif ~ '^[0-9]{9,14}$' THEN client_row.nif
    ELSE '999999999'
  END;

  IF converting_proforma THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(actor::text || ':proforma:' || (_document->>'proforma_id'), 0));
    SELECT * INTO source_row
    FROM public.faturas
    WHERE id = (_document->>'proforma_id')::uuid
      AND user_id = actor
      AND cliente_id = client_row.id
      AND tipo = 'proforma'
      AND estado <> 'anulada'
      AND is_locked IS TRUE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'A proforma não existe, não pertence ao adquirente ou já foi anulada.';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.proforma_conversions
      WHERE proforma_id = source_row.id
    ) THEN
      RAISE EXCEPTION 'Esta proforma já foi convertida.';
    END IF;
    SELECT jsonb_agg(to_jsonb(i) ORDER BY i.created_at, i.id)
    INTO source_items
    FROM public.itens_fatura AS i
    WHERE i.fatura_id = source_row.id;
    IF source_items IS NULL OR jsonb_array_length(source_items) = 0 THEN
      RAISE EXCEPTION 'A proforma não tem linhas para converter.';
    END IF;
  END IF;

  IF doc_type IN ('recibo', 'nota-credito', 'nota-debito') THEN
    IF NULLIF(_document->>'order_reference_id', '') IS NULL THEN
      RAISE EXCEPTION 'Este tipo de documento exige um documento de origem.';
    END IF;
    SELECT * INTO source_row
    FROM public.faturas
    WHERE id = (_document->>'order_reference_id')::uuid
      AND user_id = actor
      AND cliente_id = client_row.id
      AND estado <> 'anulada';
    IF NOT FOUND THEN
      RAISE EXCEPTION 'O documento de origem não existe ou não pertence ao adquirente.';
    END IF;
  END IF;

  FOR item_input IN
    SELECT value
    FROM jsonb_array_elements(CASE WHEN converting_proforma THEN source_items ELSE _items END)
  LOOP
    BEGIN
      SELECT * INTO product_row
      FROM public.produtos
      WHERE id = (item_input->>'produto_id')::uuid
        AND user_id = actor;
    EXCEPTION WHEN invalid_text_representation THEN
      RAISE EXCEPTION 'Produto inválido na linha %.', item_count + 1;
    END;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produto não encontrado na tua conta.';
    END IF;

    quantity := (item_input->>'quantidade')::numeric;
    discount_rate := COALESCE(NULLIF(item_input->>'desconto', '')::numeric, 0);
    IF quantity IS NULL OR quantity <= 0 OR discount_rate < 0 OR discount_rate > 100 THEN
      RAISE EXCEPTION 'Quantidade ou desconto inválido na linha %.', item_count + 1;
    END IF;

    unit_price := CASE WHEN converting_proforma
      THEN (item_input->>'preco_unitario')::numeric
      ELSE round(product_row.preco_unitario, 2)
    END;
    vat_rate := CASE WHEN converting_proforma
      THEN (item_input->>'taxa_iva')::numeric
      ELSE product_row.taxa_iva
    END;
    IF unit_price IS NULL OR unit_price < 0 OR vat_rate NOT IN (0, 5, 14) THEN
      RAISE EXCEPTION 'Taxa de IVA não suportada para o produto %.', product_row.nome;
    END IF;
    IF converting_proforma THEN
      net_line := (item_input->>'subtotal')::numeric;
      vat_line := (item_input->>'valor_iva')::numeric;
      gross_line := (item_input->>'total')::numeric;
    ELSE
      discount_value := round(unit_price * quantity * discount_rate / 100, 2);
      gross_line := round(unit_price * quantity - discount_value, 2);
      IF product_row.iva_incluido THEN
        net_line := CASE WHEN vat_rate = 0 THEN gross_line ELSE round(gross_line / (1 + vat_rate / 100), 2) END;
        vat_line := gross_line - net_line;
      ELSE
        net_line := gross_line;
        vat_line := round(net_line * vat_rate / 100, 2);
        gross_line := net_line + vat_line;
      END IF;
    END IF;

      IF vat_rate = 0 AND doc_type NOT IN ('proforma', 'orcamento') THEN
      IF NULLIF(item_input->>'tax_exemption_code', '') IS NULL
         OR item_input->>'tax_exemption_code' NOT IN (
             'M00', 'M02', 'M04', 'M11', 'M12', 'M13', 'M14', 'M15',
             'M17', 'M18', 'M19', 'M20', 'M30', 'M31', 'M32', 'M33',
             'M34', 'M35', 'M36', 'M37', 'M38'
           )
         OR NULLIF(trim(item_input->>'tax_exemption_reason'), '') IS NULL THEN
        RAISE EXCEPTION 'Para IVA a 0%%, indica o código e o motivo de isenção na linha %.', item_count + 1;
      END IF;
    END IF;

    subtotal := subtotal + net_line;
    vat_total := vat_total + vat_line;
    gross_total := gross_total + gross_line;
    item_count := item_count + 1;
    normalized_items := normalized_items || jsonb_build_array(jsonb_build_object(
      'produto_id', product_row.id,
      'quantidade', quantity,
      'preco_unitario', unit_price,
      'desconto', discount_rate,
      'taxa_iva', vat_rate,
      'subtotal', net_line,
      'valor_iva', vat_line,
      'total', gross_line,
      'tax_exemption_code', NULLIF(item_input->>'tax_exemption_code', ''),
      'tax_exemption_reason', NULLIF(item_input->>'tax_exemption_reason', '')
    ));
  END LOOP;

  global_discount_value := round(subtotal * global_discount_rate / 100, 2);
  IF global_discount_rate > 0 THEN
    subtotal := 0;
    vat_total := 0;
    gross_total := 0;
    FOR item_index IN 0..jsonb_array_length(normalized_items) - 1
    LOOP
      item_input := normalized_items->item_index;
      net_line := round((item_input->>'subtotal')::numeric * (1 - global_discount_rate / 100), 2);
      vat_rate := (item_input->>'taxa_iva')::numeric;
      vat_line := round(net_line * vat_rate / 100, 2);
      gross_line := net_line + vat_line;
      subtotal := subtotal + net_line;
      vat_total := vat_total + vat_line;
      gross_total := gross_total + gross_line;
    END LOOP;
  END IF;

  subtotal := round(subtotal, 2);
  vat_total := round(vat_total, 2);
  gross_total := round(gross_total, 2);
  series := CASE doc_type
    WHEN 'fatura' THEN 'FT'
    WHEN 'fatura-recibo' THEN 'FR'
    WHEN 'recibo' THEN 'RC'
    WHEN 'nota-credito' THEN 'NC'
    WHEN 'nota-debito' THEN 'ND'
    WHEN 'fatura-global' THEN 'FG'
    WHEN 'fatura-generica' THEN 'FGe'
    WHEN 'auto-faturacao' THEN 'AF'
    WHEN 'guia-remessa' THEN 'GR'
    WHEN 'proforma' THEN 'PF'
    WHEN 'orcamento' THEN 'OR'
  END;

  PERFORM pg_advisory_xact_lock(hashtextextended(actor::text || ':' || series, 0));
  doc_number := public.generate_invoice_number(actor, series);

  SELECT COALESCE(hash_doc, signature_hash, '0') INTO previous_hash
  FROM public.faturas
  WHERE user_id = actor AND serie = series
  ORDER BY created_at DESC, numero DESC
  LIMIT 1;
  previous_hash := COALESCE(previous_hash, '0');
  issued_local := to_char(issued_at AT TIME ZONE 'Africa/Luanda', 'YYYY-MM-DD"T"HH24:MI:SS');
  signed_data := doc_date::text || ';' || issued_local || ';' || doc_number || ';' || gross_total::numeric(15,2)::text || ';' || previous_hash;
  hash_doc := encode(extensions.digest(convert_to(signed_data, 'UTF8'), 'sha256'), 'base64');
  hash_extract := left(hash_doc, 4);
  atcud := public.generate_atcud(series, doc_number);
  qr_payload := 'A:' || company_row.nif
    || '*B:' || nif_client
    || '*C:' || doc_type
    || '*D:emitida'
    || '*E:' || doc_date::text
    || '*F:' || doc_number
    || '*G:' || atcud
    || '*H:' || subtotal::numeric(15,2)::text
    || '*I:' || vat_total::numeric(15,2)::text
    || '*J:' || gross_total::numeric(15,2)::text
    || '*K:' || hash_extract;

  INSERT INTO public.faturas (
    user_id, numero, serie, tipo, estado, cliente_id, data_emissao, data_vencimento,
    subtotal, total_iva, total, observacoes, metodo_pagamento, qr_code, assinatura_digital,
    signature_hash, certificate_number, is_locked, hash_doc, hash_extracto, hash_anterior,
    periodo_contabilistico, system_entry_date, desconto_global, desconto_global_valor,
    moeda, taxa_cambio, order_reference_id, order_reference_numero, buyer_user_id,
    buyer_faktura_id, guia_morada_carga,
    guia_morada_descarga, guia_matricula_viatura, guia_data_transporte,
    periodo_global_inicio, periodo_global_fim, incluir_saft
  ) VALUES (
    actor, doc_number, series, doc_type, 'rascunho', client_row.id, doc_date, due_date,
    subtotal, vat_total, gross_total, NULLIF(trim(_document->>'observacoes'), ''),
    NULLIF(_document->>'metodo_pagamento', ''), qr_payload, hash_doc, hash_doc,
    '31.1/AGT20', false, hash_doc, hash_extract, previous_hash, to_char(doc_date, 'YYYY-MM'),
    issued_at, global_discount_rate, global_discount_value, COALESCE(NULLIF(_document->>'moeda', ''), 'AOA'),
    COALESCE(NULLIF(_document->>'taxa_cambio', '')::numeric, 1),
    source_row.id, COALESCE(source_row.numero, NULLIF(_document->>'order_reference_numero', '')),
    NULLIF(_document->>'buyer_user_id', '')::uuid,
    NULLIF(_document->>'buyer_faktura_id', ''), _document->>'guia_morada_carga',
    _document->>'guia_morada_descarga', _document->>'guia_matricula_viatura',
    NULLIF(_document->>'guia_data_transporte', '')::date,
    NULLIF(_document->>'periodo_global_inicio', '')::date,
    NULLIF(_document->>'periodo_global_fim', '')::date,
    doc_type NOT IN ('proforma', 'orcamento')
  ) RETURNING id INTO invoice_id;

  FOR line_items IN SELECT value FROM jsonb_array_elements(normalized_items)
  LOOP
    INSERT INTO public.itens_fatura (
      fatura_id, produto_id, quantidade, preco_unitario, desconto, taxa_iva,
      subtotal, valor_iva, total, tax_exemption_code, tax_exemption_reason
    ) VALUES (
      invoice_id, (line_items->>'produto_id')::uuid, (line_items->>'quantidade')::numeric,
      (line_items->>'preco_unitario')::numeric, (line_items->>'desconto')::numeric,
      (line_items->>'taxa_iva')::numeric, (line_items->>'subtotal')::numeric,
      (line_items->>'valor_iva')::numeric, (line_items->>'total')::numeric,
      line_items->>'tax_exemption_code', line_items->>'tax_exemption_reason'
    );
  END LOOP;

  PERFORM set_config('app.issue_agt_document', 'on', true);
  UPDATE public.faturas SET estado = 'emitida', is_locked = true WHERE id = invoice_id;
  IF converting_proforma THEN
    INSERT INTO public.proforma_conversions (proforma_id, fatura_id, user_id, notes)
    VALUES (
      source_row.id,
      invoice_id,
      actor,
      'Proforma ' || source_row.numero || ' convertida em Fatura ' || doc_number
    );
  END IF;
  RETURN invoice_id;
END;
$$;

REVOKE ALL ON FUNCTION public.issue_agt_document(uuid, jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.issue_agt_document(uuid, jsonb, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.lock_emitted_invoice()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.is_locked IS TRUE THEN
    IF (to_jsonb(NEW) - ARRAY['estado', 'data_pagamento', 'updated_at'])
       IS DISTINCT FROM
       (to_jsonb(OLD) - ARRAY['estado', 'data_pagamento', 'updated_at']) THEN
      RAISE EXCEPTION 'Documento bloqueado: os dados não podem ser alterados após emissão.';
    END IF;
    IF NEW.estado IS DISTINCT FROM OLD.estado
       AND NOT (
         OLD.estado IN ('emitida', 'vencida')
         AND NEW.estado IN ('paga', 'anulada')
       ) AND NOT (
         OLD.estado = 'emitida'
         AND NEW.estado = 'vencida'
         AND NEW.data_vencimento < CURRENT_DATE
       ) THEN
      RAISE EXCEPTION 'Transição de estado inválida para um documento bloqueado.';
    END IF;
    IF NEW.estado = 'paga' AND NEW.data_pagamento IS NULL THEN
      RAISE EXCEPTION 'Indica a data de pagamento ao marcar o documento como pago.';
    END IF;
    IF NEW.estado = 'paga' AND (
      NEW.data_pagamento < NEW.data_emissao
      OR NEW.data_pagamento > CURRENT_DATE
    ) THEN
      RAISE EXCEPTION 'A data de pagamento tem de estar entre a emissão e hoje.';
    END IF;
    IF NEW.estado IS NOT DISTINCT FROM OLD.estado
       AND NEW.data_pagamento IS DISTINCT FROM OLD.data_pagamento THEN
      RAISE EXCEPTION 'A data de pagamento só pode ser definida ao marcar como pago.';
    END IF;
    IF NEW.estado = 'anulada' AND NEW.data_pagamento IS DISTINCT FROM OLD.data_pagamento THEN
      RAISE EXCEPTION 'A anulação não pode alterar a data de pagamento.';
    END IF;
  ELSIF NEW.estado = 'emitida' THEN
    NEW.is_locked := true;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_invoice_lock ON public.faturas;
DROP TRIGGER IF EXISTS lock_emitted_invoice_trigger ON public.faturas;
UPDATE public.faturas
SET is_locked = true
WHERE estado <> 'rascunho'
  AND COALESCE(is_locked, false) = false;
CREATE TRIGGER enforce_invoice_lock
  BEFORE UPDATE ON public.faturas
  FOR EACH ROW EXECUTE FUNCTION public.lock_emitted_invoice();

CREATE OR REPLACE FUNCTION public.guard_fiscal_document_issuance()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF (NEW.estado <> 'rascunho' OR COALESCE(NEW.is_locked, false))
       AND current_setting('app.issue_agt_document', true) IS DISTINCT FROM 'on' THEN
      RAISE EXCEPTION 'Emite documentos através do fluxo fiscal seguro.';
    END IF;
    RETURN NEW;
  END IF;

  IF NOT COALESCE(OLD.is_locked, false) THEN
    IF NEW.estado IS DISTINCT FROM OLD.estado
       AND (
         NEW.estado <> 'emitida'
         OR current_setting('app.issue_agt_document', true) IS DISTINCT FROM 'on'
       ) THEN
      RAISE EXCEPTION 'Emite documentos através do fluxo fiscal seguro.';
    END IF;
    IF NEW.is_locked IS DISTINCT FROM OLD.is_locked
       AND current_setting('app.issue_agt_document', true) IS DISTINCT FROM 'on' THEN
      RAISE EXCEPTION 'O bloqueio do documento é controlado pelo servidor.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_fiscal_document_issuance ON public.faturas;
CREATE TRIGGER guard_fiscal_document_issuance
  BEFORE INSERT OR UPDATE ON public.faturas
  FOR EACH ROW EXECUTE FUNCTION public.guard_fiscal_document_issuance();

CREATE OR REPLACE FUNCTION public.prevent_locked_invoice_delete()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF COALESCE(OLD.is_locked, false) THEN
    RAISE EXCEPTION 'Um documento emitido não pode ser apagado.';
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS prevent_locked_invoice_delete ON public.faturas;
CREATE TRIGGER prevent_locked_invoice_delete
  BEFORE DELETE ON public.faturas
  FOR EACH ROW EXECUTE FUNCTION public.prevent_locked_invoice_delete();

DROP POLICY IF EXISTS "Users can create their own invoices" ON public.faturas;
DROP POLICY IF EXISTS "Users can delete their own invoices" ON public.faturas;
REVOKE INSERT, DELETE ON public.faturas FROM authenticated;

DROP POLICY IF EXISTS "Users can create items for their invoices" ON public.itens_fatura;
DROP POLICY IF EXISTS "Users can update items of their invoices" ON public.itens_fatura;
DROP POLICY IF EXISTS "Users can delete items of their invoices" ON public.itens_fatura;
REVOKE INSERT, UPDATE, DELETE ON public.itens_fatura FROM authenticated;

DROP POLICY IF EXISTS "Users can create their own conversions" ON public.proforma_conversions;
REVOKE INSERT ON public.proforma_conversions FROM authenticated;

CREATE OR REPLACE FUNCTION public.prevent_locked_invoice_item_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  document_locked boolean;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    SELECT is_locked INTO document_locked
    FROM public.faturas
    WHERE id = OLD.fatura_id;
    IF document_locked IS TRUE THEN
      RAISE EXCEPTION 'As linhas de um documento emitido não podem ser alteradas.';
    END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    SELECT is_locked INTO document_locked
    FROM public.faturas
    WHERE id = NEW.fatura_id;
    IF document_locked IS TRUE THEN
      RAISE EXCEPTION 'As linhas de um documento emitido não podem ser alteradas.';
    END IF;
    RETURN NEW;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS prevent_locked_invoice_item_changes ON public.itens_fatura;
CREATE TRIGGER prevent_locked_invoice_item_changes
  BEFORE INSERT OR UPDATE OR DELETE ON public.itens_fatura
  FOR EACH ROW EXECUTE FUNCTION public.prevent_locked_invoice_item_changes();
