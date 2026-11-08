CREATE TABLE IF NOT EXISTS public.seguradoras_parceiras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  nome text NOT NULL,
  nif text NOT NULL,
  licenca_arseg text NOT NULL,
  produtos text[] NOT NULL DEFAULT '{}',
  licenca_verificada boolean NOT NULL DEFAULT false,
  ativo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (nif)
);

ALTER TABLE public.consent_events
  ADD COLUMN IF NOT EXISTS insurer_id uuid REFERENCES public.seguradoras_parceiras(id) ON DELETE SET NULL;
ALTER TABLE public.consent_events DROP CONSTRAINT IF EXISTS consent_events_consent_type_check;
ALTER TABLE public.consent_events
  ADD CONSTRAINT consent_events_consent_type_check
  CHECK (consent_type IN ('terms_privacy', 'saft_analysis', 'bank_share', 'insurance_share'));
ALTER TABLE public.consent_events DROP CONSTRAINT IF EXISTS consent_events_check;
ALTER TABLE public.consent_events
  ADD CONSTRAINT consent_events_bank_share_check
  CHECK (consent_type <> 'bank_share' OR (bank_id IS NOT NULL AND request_id IS NOT NULL));
ALTER TABLE public.consent_events
  ADD CONSTRAINT consent_events_insurance_share_check
  CHECK (consent_type <> 'insurance_share' OR (insurer_id IS NOT NULL AND request_id IS NOT NULL));

GRANT SELECT, UPDATE ON public.seguradoras_parceiras TO authenticated;
GRANT ALL ON public.seguradoras_parceiras TO service_role;
ALTER TABLE public.seguradoras_parceiras ENABLE ROW LEVEL SECURITY;

CREATE POLICY "verified insurer directory and owner access"
  ON public.seguradoras_parceiras FOR SELECT TO authenticated
  USING (
    (ativo AND licenca_verificada)
    OR owner_user_id = auth.uid()
    OR public.tem_papel(auth.uid(), 'admin')
  );
CREATE POLICY "admins manage insurer verification"
  ON public.seguradoras_parceiras FOR UPDATE TO authenticated
  USING (public.tem_papel(auth.uid(), 'admin'))
  WITH CHECK (public.tem_papel(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.enforce_insurer_partner_verification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.licenca_verificada := false;
    NEW.ativo := false;
  ELSE
    IF NEW.licenca_verificada AND NOT OLD.licenca_verificada
      AND NOT public.tem_papel(auth.uid(), 'admin') THEN
      RAISE EXCEPTION 'Só a administração pode verificar a licença da seguradora.';
    END IF;
    IF NEW.ativo AND (NOT NEW.licenca_verificada OR NULLIF(trim(NEW.licenca_arseg), '') IS NULL) THEN
      RAISE EXCEPTION 'A seguradora precisa de licença ARSEG verificada antes de ser activada.';
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enforce_insurer_partner_verification
  BEFORE INSERT OR UPDATE ON public.seguradoras_parceiras
  FOR EACH ROW EXECUTE FUNCTION public.enforce_insurer_partner_verification();

INSERT INTO public.seguradoras_parceiras (
  owner_user_id, nome, nif, licenca_arseg, produtos
)
SELECT
  p.user_id,
  COALESCE(NULLIF(p.instituicao_nome, ''), p.nome),
  COALESCE(NULLIF(p.registo_numero, ''), p.nif),
  COALESCE(NULLIF(p.licenca_numero, ''), 'por_verificar'),
  COALESCE(p.produtos_seguro, '{}')
FROM public.profiles p
JOIN public.user_roles r ON r.user_id = p.user_id AND r.role::text = 'seguradora'
WHERE COALESCE(NULLIF(p.registo_numero, ''), p.nif) IS NOT NULL
ON CONFLICT (owner_user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.provision_giro_insurer()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  account_kind text;
BEGIN
  account_kind := COALESCE(NEW.raw_user_meta_data->>'account_type', 'particular');
  IF account_kind = 'seguradora' THEN
    INSERT INTO public.seguradoras_parceiras (
      owner_user_id, nome, nif, licenca_arseg, produtos
    )
    SELECT
      p.user_id,
      COALESCE(NULLIF(p.instituicao_nome, ''), p.nome),
      COALESCE(NULLIF(p.registo_numero, ''), NULLIF(p.nif, '')),
      COALESCE(NULLIF(p.licenca_numero, ''), 'por_verificar'),
      COALESCE(p.produtos_seguro, '{}')
    FROM public.profiles p
    WHERE p.user_id = NEW.id
    ON CONFLICT (owner_user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS zzz_provision_giro_insurer ON auth.users;
CREATE TRIGGER zzz_provision_giro_insurer
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.provision_giro_insurer();

ALTER TABLE public.seguros_pedidos
  ADD COLUMN IF NOT EXISTS seguradora_id uuid REFERENCES public.seguradoras_parceiras(id),
  ADD COLUMN IF NOT EXISTS partilha_autorizada boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS partilhado_em timestamptz,
  ADD COLUMN IF NOT EXISTS empresa_nome text,
  ADD COLUMN IF NOT EXISTS empresa_nif text,
  ADD COLUMN IF NOT EXISTS proposta_valor numeric,
  ADD COLUMN IF NOT EXISTS notas_seguradora text,
  ADD COLUMN IF NOT EXISTS resposta_por uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS resposta_em timestamptz;

DROP POLICY IF EXISTS "own seguros select" ON public.seguros_pedidos;
DROP POLICY IF EXISTS "own seguros insert" ON public.seguros_pedidos;
DROP POLICY IF EXISTS "own seguros update" ON public.seguros_pedidos;

CREATE OR REPLACE FUNCTION public.has_active_insurance_consent(
  _user_id uuid,
  _insurer_id uuid,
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
      AND consent_type = 'insurance_share'
      AND insurer_id = _insurer_id
      AND request_id = _request_id
    ORDER BY created_at DESC, id DESC
    LIMIT 1
  ), false)
$$;

REVOKE ALL ON FUNCTION public.has_active_insurance_consent(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_active_insurance_consent(uuid, uuid, uuid) TO authenticated, service_role;

CREATE POLICY "owners admins and assigned insurers read insurance requests"
  ON public.seguros_pedidos FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.tem_papel(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.seguradoras_parceiras s
      WHERE s.id = seguros_pedidos.seguradora_id
        AND s.owner_user_id = auth.uid()
        AND s.ativo
        AND s.licenca_verificada
        AND public.has_active_insurance_consent(seguros_pedidos.user_id, seguros_pedidos.seguradora_id, seguros_pedidos.id)
    )
  );

CREATE POLICY "owners submit consented requests to active insurers"
  ON public.seguros_pedidos FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND estado = 'pendente'
    AND seguradora_id IS NOT NULL
    AND NOT partilha_autorizada
    AND partilhado_em IS NULL
    AND EXISTS (
      SELECT 1 FROM public.seguradoras_parceiras s
      WHERE s.id = seguros_pedidos.seguradora_id
        AND s.ativo
        AND s.licenca_verificada
    )
    AND EXISTS (
      SELECT 1 FROM public.user_roles r
      WHERE r.user_id = auth.uid() AND r.role::text IN ('operador', 'contador')
    )
    AND proposta_valor IS NULL
    AND notas_seguradora IS NULL
    AND (
      empresa_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.empresas e
        WHERE e.id = seguros_pedidos.empresa_id AND e.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "assigned insurers update their requests"
  ON public.seguros_pedidos FOR UPDATE TO authenticated
  USING (
    public.tem_papel(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.seguradoras_parceiras s
      WHERE s.id = seguros_pedidos.seguradora_id
        AND s.owner_user_id = auth.uid()
        AND s.ativo
        AND s.licenca_verificada
        AND public.has_active_insurance_consent(seguros_pedidos.user_id, seguros_pedidos.seguradora_id, seguros_pedidos.id)
    )
  )
  WITH CHECK (
    public.tem_papel(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.seguradoras_parceiras s
      WHERE s.id = seguros_pedidos.seguradora_id
        AND s.owner_user_id = auth.uid()
        AND s.ativo
        AND s.licenca_verificada
        AND public.has_active_insurance_consent(seguros_pedidos.user_id, seguros_pedidos.seguradora_id, seguros_pedidos.id)
    )
    AND estado IN ('pendente', 'em_contacto', 'proposta', 'fechado', 'rejeitado')
  );

CREATE OR REPLACE FUNCTION public.stamp_insurance_request_sharing()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.partilha_autorizada := false;
    NEW.partilhado_em := NULL;
    NEW.estado := 'pendente';
    NEW.proposta_valor := NULL;
    NEW.notas_seguradora := NULL;
    NEW.resposta_por := NULL;
    NEW.resposta_em := NULL;
  ELSIF NEW.estado IS DISTINCT FROM OLD.estado
    OR NEW.proposta_valor IS DISTINCT FROM OLD.proposta_valor
    OR NEW.notas_seguradora IS DISTINCT FROM OLD.notas_seguradora THEN
    NEW.resposta_por := auth.uid();
    NEW.resposta_em := now();
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_giro_insurance_consent(
  _request_id uuid,
  _granted boolean,
  _document_version text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  request_row public.seguros_pedidos%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR _document_version IS NULL OR char_length(_document_version) > 80 THEN
    RAISE EXCEPTION 'Sessão ou versão de consentimento inválida.';
  END IF;

  SELECT * INTO request_row
  FROM public.seguros_pedidos
  WHERE id = _request_id AND user_id = auth.uid()
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido de seguro não encontrado.';
  END IF;

  IF _granted AND NOT EXISTS (
    SELECT 1 FROM public.seguradoras_parceiras s
    WHERE s.id = request_row.seguradora_id AND s.ativo AND s.licenca_verificada
  ) THEN
    RAISE EXCEPTION 'A seguradora não está activa ou verificada.';
  END IF;

  INSERT INTO public.consent_events (
    user_id, consent_type, granted, document_version, insurer_id, request_id
  ) VALUES (
    auth.uid(), 'insurance_share', _granted, _document_version,
    request_row.seguradora_id, request_row.id
  );

  UPDATE public.seguros_pedidos
  SET partilha_autorizada = _granted,
      partilhado_em = CASE WHEN _granted THEN now() ELSE NULL END
  WHERE id = request_row.id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_giro_insurance_consent(uuid, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_giro_insurance_consent(uuid, boolean, text) TO authenticated;

CREATE TRIGGER trg_stamp_insurance_request_sharing
  BEFORE INSERT OR UPDATE ON public.seguros_pedidos
  FOR EACH ROW EXECUTE FUNCTION public.stamp_insurance_request_sharing();

REVOKE UPDATE ON public.seguros_pedidos FROM authenticated;
GRANT UPDATE (estado, proposta_valor, notas_seguradora)
  ON public.seguros_pedidos TO authenticated;