-- Proposta para revisão manual. Não executar antes de rever as políticas e as
-- migrações de reembolso existentes em migrations_propostas.

-- Tipos configuráveis de documentação da instituição.
CREATE TABLE IF NOT EXISTS public.documentos_financiador_tipos (
  codigo text PRIMARY KEY,
  nome text NOT NULL,
  descricao text NOT NULL,
  categoria text NOT NULL CHECK (categoria IN ('verificacao', 'condicoes')),
  obrigatorio boolean NOT NULL DEFAULT false,
  validade_meses integer CHECK (validade_meses IS NULL OR validade_meses BETWEEN 1 AND 600),
  aplica_a text[] NOT NULL CHECK (
    cardinality(aplica_a) > 0
    AND aplica_a <@ ARRAY['banco', 'microcredito', 'seguradora']::text[]
  ),
  ordem integer NOT NULL DEFAULT 0
);

COMMENT ON TABLE public.documentos_financiador_tipos IS
  'Tipos de documentos institucionais aceites e exigidos pela Aptus.';
COMMENT ON COLUMN public.documentos_financiador_tipos.validade_meses IS
  'Nulo significa que o tipo não impõe um prazo padrão de validade.';

INSERT INTO public.documentos_financiador_tipos
  (codigo, nome, descricao, categoria, obrigatorio, validade_meses, aplica_a, ordem)
VALUES
  ('licenca_bna', 'Licença ou autorização do BNA', 'Documento oficial que comprova a autorização da instituição pelo BNA.', 'verificacao', true, NULL, ARRAY['banco', 'microcredito'], 10),
  ('certidao_comercial', 'Certidão de registo comercial', 'Certidão actualizada do registo comercial da instituição.', 'verificacao', true, NULL, ARRAY['banco', 'microcredito', 'seguradora'], 20),
  ('nif', 'Comprovativo de NIF', 'Comprovativo de inscrição fiscal da instituição.', 'verificacao', true, NULL, ARRAY['banco', 'microcredito', 'seguradora'], 30),
  ('representante_procuracao', 'Representante legal e procuração', 'Identificação do representante legal e documento que comprova os poderes de representação.', 'verificacao', true, NULL, ARRAY['banco', 'microcredito', 'seguradora'], 40),
  ('comprovativo_iban', 'Comprovativo de IBAN', 'Comprovativo da conta institucional indicada para transferências directas entre as partes.', 'verificacao', true, NULL, ARRAY['banco', 'microcredito', 'seguradora'], 50),
  ('politica_credito', 'Política de crédito', 'Política ou critérios internos de análise e concessão de crédito.', 'condicoes', true, NULL, ARRAY['banco', 'microcredito'], 60),
  ('politica_aml', 'Política AML/KYC ou declaração de conformidade', 'Política de prevenção do branqueamento de capitais e procedimentos de identificação, ou declaração de conformidade.', 'verificacao', true, NULL, ARRAY['banco', 'microcredito', 'seguradora'], 70),
  ('estatutos', 'Estatutos', 'Estatutos actualizados da instituição.', 'verificacao', false, NULL, ARRAY['banco', 'microcredito', 'seguradora'], 110),
  ('diario_republica', 'Publicação no Diário da República', 'Publicação oficial dos actos constitutivos ou alterações relevantes.', 'verificacao', false, NULL, ARRAY['banco', 'microcredito', 'seguradora'], 120),
  ('tabela_taxas', 'Tabela de taxas', 'Tabela de taxas, comissões e encargos aplicáveis aos produtos da instituição.', 'condicoes', false, NULL, ARRAY['banco', 'microcredito'], 130),
  ('condicoes_gerais', 'Condições gerais', 'Condições gerais aplicáveis aos produtos e serviços disponibilizados.', 'condicoes', false, NULL, ARRAY['banco', 'microcredito', 'seguradora'], 140),
  ('minuta_contrato', 'Minuta de contrato', 'Modelo contratual utilizado pela instituição.', 'condicoes', false, NULL, ARRAY['banco', 'microcredito'], 150),
  ('registo_dados_pessoais', 'Registo de dados pessoais', 'Comprovativo ou declaração relativa ao registo e tratamento de dados pessoais.', 'verificacao', false, NULL, ARRAY['banco', 'microcredito', 'seguradora'], 160)
ON CONFLICT (codigo) DO NOTHING;

-- Registos versionados: substituir significa inserir uma nova linha, nunca
-- apagar a versão anterior.
CREATE TABLE IF NOT EXISTS public.documentos_financiador (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  banco_id uuid NOT NULL REFERENCES public.bancos_parceiros(id) ON DELETE RESTRICT,
  tipo_codigo text NOT NULL REFERENCES public.documentos_financiador_tipos(codigo) ON DELETE RESTRICT,
  storage_path text NOT NULL UNIQUE,
  nome_ficheiro text NOT NULL CHECK (length(btrim(nome_ficheiro)) BETWEEN 1 AND 255),
  tamanho bigint NOT NULL CHECK (tamanho BETWEEN 1 AND 10485760),
  mime text NOT NULL CHECK (mime IN ('application/pdf', 'image/jpeg', 'image/png')),
  emitido_em date,
  valido_ate date,
  estado text NOT NULL DEFAULT 'submetido'
    CHECK (estado IN ('submetido', 'em_revisao', 'aceite', 'recusado', 'expirado')),
  motivo_recusa text,
  submetido_por uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  revisto_por uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  revisto_em timestamptz,
  versao integer NOT NULL DEFAULT 1 CHECK (versao > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (valido_ate IS NULL OR emitido_em IS NULL OR valido_ate >= emitido_em),
  UNIQUE (banco_id, tipo_codigo, versao)
);

CREATE INDEX IF NOT EXISTS idx_documentos_financiador_latest
  ON public.documentos_financiador (banco_id, tipo_codigo, versao DESC, created_at DESC);

COMMENT ON TABLE public.documentos_financiador IS
  'Documentos institucionais privados; cada substituição cria uma nova versão.';
COMMENT ON COLUMN public.documentos_financiador.estado IS
  'O estado expirado é também calculado na consulta de estado quando a validade aceite terminou.';

-- Regista aberturas de documentos através da RPC de acesso.
CREATE TABLE IF NOT EXISTS public.documentos_acessos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  documento_id uuid NOT NULL REFERENCES public.documentos_financiador(id) ON DELETE RESTRICT,
  banco_id uuid NOT NULL REFERENCES public.bancos_parceiros(id) ON DELETE RESTRICT,
  actor_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_documentos_acessos_documento_created
  ON public.documentos_acessos (documento_id, created_at DESC);

-- Reserva os números sequenciais por ano e mantém a correspondência com o
-- desembolso. As referências das prestações são derivadas da referência-base.
CREATE TABLE IF NOT EXISTS public.financiador_referencia_contadores (
  ano integer PRIMARY KEY CHECK (ano BETWEEN 2000 AND 9999),
  ultimo_numero integer NOT NULL CHECK (ultimo_numero BETWEEN 0 AND 999999)
);

CREATE TABLE IF NOT EXISTS public.financiador_referencias (
  desembolso_id uuid PRIMARY KEY REFERENCES public.desembolsos(id) ON DELETE RESTRICT,
  banco_id uuid NOT NULL REFERENCES public.bancos_parceiros(id) ON DELETE RESTRICT,
  ano integer NOT NULL CHECK (ano BETWEEN 2000 AND 9999),
  numero integer NOT NULL CHECK (numero BETWEEN 1 AND 999999),
  referencia text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ano, numero)
);

ALTER TABLE public.documentos_financiador_tipos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documentos_financiador ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documentos_acessos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financiador_referencia_contadores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financiador_referencias ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.documentos_financiador_tipos TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.documentos_financiador_tipos TO authenticated;
GRANT SELECT ON public.documentos_financiador, public.documentos_acessos TO authenticated;
GRANT INSERT (
  banco_id, tipo_codigo, storage_path, nome_ficheiro, tamanho, mime,
  emitido_em, valido_ate, submetido_por
) ON public.documentos_financiador TO authenticated;
GRANT UPDATE (estado, motivo_recusa, revisto_por, revisto_em)
  ON public.documentos_financiador TO authenticated;
GRANT ALL ON public.documentos_financiador_tipos, public.documentos_financiador,
  public.documentos_acessos, public.financiador_referencia_contadores,
  public.financiador_referencias TO service_role;

DROP POLICY IF EXISTS "Autenticados consultam tipos de documentos" ON public.documentos_financiador_tipos;
CREATE POLICY "Autenticados consultam tipos de documentos"
  ON public.documentos_financiador_tipos FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Administradores gerem tipos de documentos" ON public.documentos_financiador_tipos;
CREATE POLICY "Administradores gerem tipos de documentos"
  ON public.documentos_financiador_tipos FOR ALL TO authenticated
  USING (public.tem_papel(auth.uid(), 'admin'))
  WITH CHECK (public.tem_papel(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Instituicao e administradores consultam documentos" ON public.documentos_financiador;
CREATE POLICY "Instituicao e administradores consultam documentos"
  ON public.documentos_financiador FOR SELECT TO authenticated
  USING (
    public.tem_papel(auth.uid(), 'admin')
    OR banco_id = public.banco_do_utilizador(auth.uid())
  );

DROP POLICY IF EXISTS "Responsavel da instituicao submete documentos" ON public.documentos_financiador;
CREATE POLICY "Responsavel da instituicao submete documentos"
  ON public.documentos_financiador FOR INSERT TO authenticated
  WITH CHECK (
    public.tem_papel(auth.uid(), 'banco')
    AND banco_id = public.banco_do_utilizador(auth.uid())
    AND submetido_por = auth.uid()
  );

DROP POLICY IF EXISTS "Administradores reveem documentos" ON public.documentos_financiador;
CREATE POLICY "Administradores reveem documentos"
  ON public.documentos_financiador FOR UPDATE TO authenticated
  USING (public.tem_papel(auth.uid(), 'admin'))
  WITH CHECK (public.tem_papel(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Instituicao e administradores consultam acessos" ON public.documentos_acessos;
CREATE POLICY "Instituicao e administradores consultam acessos"
  ON public.documentos_acessos FOR SELECT TO authenticated
  USING (
    public.tem_papel(auth.uid(), 'admin')
    OR banco_id = public.banco_do_utilizador(auth.uid())
  );

-- Buckets privados e políticas próprias; não altera as políticas dos buckets
-- que já existem.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'financiadores-docs',
  'financiadores-docs',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 10485760,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Instituicao e administradores leem documentos financiador" ON storage.objects;
CREATE POLICY "Instituicao e administradores leem documentos financiador"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'financiadores-docs'
    AND EXISTS (
      SELECT 1
      FROM public.documentos_financiador d
      WHERE d.storage_path = storage.objects.name
        AND (
          public.tem_papel(auth.uid(), 'admin')
          OR d.banco_id = public.banco_do_utilizador(auth.uid())
        )
    )
  );

DROP POLICY IF EXISTS "Responsavel carrega documentos do seu financiador" ON storage.objects;
CREATE POLICY "Responsavel carrega documentos do seu financiador"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'financiadores-docs'
    AND public.tem_papel(auth.uid(), 'banco')
    AND split_part(storage.objects.name, '/', 1) = public.banco_do_utilizador(auth.uid())::text
    AND EXISTS (
      SELECT 1
      FROM public.documentos_financiador_tipos t
      JOIN public.bancos_parceiros b
        ON b.id = public.banco_do_utilizador(auth.uid())
       AND b.tipo = ANY(t.aplica_a)
      WHERE t.codigo = split_part(storage.objects.name, '/', 2)
    )
    AND storage.objects.metadata->>'mimetype' IN ('application/pdf', 'image/jpeg', 'image/png')
  );

DROP POLICY IF EXISTS "Responsavel remove apenas uploads orfaos" ON storage.objects;
CREATE POLICY "Responsavel remove apenas uploads orfaos"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'financiadores-docs'
    AND split_part(storage.objects.name, '/', 1) = public.banco_do_utilizador(auth.uid())::text
    AND NOT EXISTS (
      SELECT 1
      FROM public.documentos_financiador d
      WHERE d.storage_path = storage.objects.name
    )
  );

-- Confirma o ficheiro no bucket, os metadados e o prazo configurado; a versão
-- é atribuída no servidor para evitar colisões entre substituições simultâneas.
CREATE OR REPLACE FUNCTION public.preparar_documento_financiador()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage, pg_temp
AS $$
DECLARE
  tipo_row public.documentos_financiador_tipos%ROWTYPE;
  ficheiro_metadata jsonb;
  tamanho_metadata bigint;
BEGIN
  IF auth.uid() IS NULL
     OR NOT public.tem_papel(auth.uid(), 'banco')
     OR NEW.submetido_por IS DISTINCT FROM auth.uid()
     OR NEW.banco_id IS DISTINCT FROM public.banco_do_utilizador(auth.uid()) THEN
    RAISE EXCEPTION 'Só o responsável associado pode submeter documentos da instituição.';
  END IF;

  SELECT * INTO tipo_row
  FROM public.documentos_financiador_tipos
  WHERE codigo = NEW.tipo_codigo;
  IF NOT FOUND OR NOT EXISTS (
    SELECT 1
    FROM public.bancos_parceiros b
    WHERE b.id = NEW.banco_id
      AND b.tipo = ANY(tipo_row.aplica_a)
  ) THEN
    RAISE EXCEPTION 'Este tipo de documento não se aplica à instituição.';
  END IF;

  IF split_part(NEW.storage_path, '/', 1) <> NEW.banco_id::text
     OR split_part(NEW.storage_path, '/', 2) <> NEW.tipo_codigo
     OR split_part(NEW.storage_path, '/', 3) = ''
     OR array_length(string_to_array(NEW.storage_path, '/'), 1) <> 3 THEN
    RAISE EXCEPTION 'O caminho do ficheiro não corresponde à instituição e ao tipo de documento.';
  END IF;

  SELECT metadata INTO ficheiro_metadata
  FROM storage.objects
  WHERE bucket_id = 'financiadores-docs'
    AND name = NEW.storage_path;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Carrega o ficheiro privado antes de registar o documento.';
  END IF;
  IF ficheiro_metadata->>'mimetype' IS DISTINCT FROM NEW.mime
     OR NEW.mime NOT IN ('application/pdf', 'image/jpeg', 'image/png') THEN
    RAISE EXCEPTION 'O tipo do ficheiro não corresponde a PDF, JPG ou PNG.';
  END IF;
  IF COALESCE(ficheiro_metadata->>'size', '') !~ '^[0-9]+$' THEN
    RAISE EXCEPTION 'Não foi possível validar o tamanho do ficheiro.';
  END IF;
  tamanho_metadata := (ficheiro_metadata->>'size')::bigint;
  IF tamanho_metadata NOT BETWEEN 1 AND 10485760 OR NEW.tamanho <> tamanho_metadata THEN
    RAISE EXCEPTION 'O ficheiro deve ter entre 1 byte e 10 MB e o tamanho registado tem de corresponder.';
  END IF;

  IF NEW.emitido_em IS NOT NULL AND NEW.emitido_em > CURRENT_DATE THEN
    RAISE EXCEPTION 'A data de emissão não pode estar no futuro.';
  END IF;
  IF tipo_row.validade_meses IS NOT NULL THEN
    IF NEW.emitido_em IS NULL OR NEW.valido_ate IS NULL THEN
      RAISE EXCEPTION 'Este tipo de documento exige data de emissão e validade.';
    END IF;
    IF NEW.valido_ate > (NEW.emitido_em + make_interval(months => tipo_row.validade_meses))::date THEN
      RAISE EXCEPTION 'A validade indicada excede o prazo configurado para este tipo de documento.';
    END IF;
  END IF;
  IF NEW.valido_ate IS NOT NULL AND NEW.valido_ate < CURRENT_DATE THEN
    RAISE EXCEPTION 'Não é possível submeter um documento já expirado.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.banco_id::text || ':' || NEW.tipo_codigo, 0));
  SELECT COALESCE(max(versao), 0) + 1 INTO NEW.versao
  FROM public.documentos_financiador
  WHERE banco_id = NEW.banco_id
    AND tipo_codigo = NEW.tipo_codigo;
  NEW.estado := 'submetido';
  NEW.motivo_recusa := NULL;
  NEW.revisto_por := NULL;
  NEW.revisto_em := NULL;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_preparar_documento_financiador ON public.documentos_financiador;
CREATE TRIGGER trg_preparar_documento_financiador
  BEFORE INSERT ON public.documentos_financiador
  FOR EACH ROW EXECUTE FUNCTION public.preparar_documento_financiador();

-- Só um administrador pode alterar a revisão; aceitar exige validade vigente
-- e recusar exige um motivo.
CREATE OR REPLACE FUNCTION public.validar_revisao_documento_financiador()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  validade_meses_tipo integer;
BEGIN
  IF NEW.estado IS NOT DISTINCT FROM OLD.estado THEN
    RETURN NEW;
  END IF;
  IF NOT public.tem_papel(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Só um administrador pode rever documentos do financiador.';
  END IF;
  IF NEW.estado NOT IN ('em_revisao', 'aceite', 'recusado') THEN
    RAISE EXCEPTION 'Estado de revisão inválido.';
  END IF;
  IF NEW.estado = 'recusado' AND NULLIF(btrim(NEW.motivo_recusa), '') IS NULL THEN
    RAISE EXCEPTION 'Indica o motivo da recusa.';
  END IF;
  IF NEW.estado = 'aceite' THEN
    SELECT validade_meses INTO validade_meses_tipo
    FROM public.documentos_financiador_tipos
    WHERE codigo = NEW.tipo_codigo;
    IF validade_meses_tipo IS NOT NULL
       AND (NEW.emitido_em IS NULL OR NEW.valido_ate IS NULL) THEN
      RAISE EXCEPTION 'Este tipo de documento exige data de emissão e validade.';
    END IF;
    IF NEW.valido_ate IS NOT NULL AND NEW.valido_ate < CURRENT_DATE THEN
      RAISE EXCEPTION 'Não é possível aceitar um documento expirado.';
    END IF;
    NEW.motivo_recusa := NULL;
  END IF;
  NEW.revisto_por := auth.uid();
  NEW.revisto_em := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validar_revisao_documento_financiador ON public.documentos_financiador;
CREATE TRIGGER trg_validar_revisao_documento_financiador
  BEFORE UPDATE ON public.documentos_financiador
  FOR EACH ROW EXECUTE FUNCTION public.validar_revisao_documento_financiador();

-- Informa o responsável quando o administrador aceita ou recusa uma versão.
CREATE OR REPLACE FUNCTION public.notificar_revisao_documento_financiador()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  responsavel uuid;
  nome_tipo text;
BEGIN
  IF NEW.estado IS DISTINCT FROM OLD.estado
     AND NEW.estado IN ('aceite', 'recusado') THEN
    SELECT owner_user_id INTO responsavel
    FROM public.bancos_parceiros
    WHERE id = NEW.banco_id;
    SELECT nome INTO nome_tipo
    FROM public.documentos_financiador_tipos
    WHERE codigo = NEW.tipo_codigo;
    IF responsavel IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, type, title, message)
      VALUES (
        responsavel,
        CASE WHEN NEW.estado = 'aceite' THEN 'success' ELSE 'error' END,
        CASE WHEN NEW.estado = 'aceite' THEN 'Documento institucional aceite' ELSE 'Documento institucional recusado' END,
        nome_tipo || CASE WHEN NEW.estado = 'aceite'
          THEN ' foi aceite.'
          ELSE ' foi recusado. ' || NEW.motivo_recusa
        END
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notificar_revisao_documento_financiador ON public.documentos_financiador;
CREATE TRIGGER trg_notificar_revisao_documento_financiador
  AFTER UPDATE ON public.documentos_financiador
  FOR EACH ROW EXECUTE FUNCTION public.notificar_revisao_documento_financiador();

-- Função privada usada pelos guardas de servidor. Não é executável directamente
-- por clientes autenticados.
CREATE OR REPLACE FUNCTION public.financiador_documentacao_completa(_banco_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE((
    SELECT b.ativo
       AND b.licenca_verificada
       AND EXISTS (
         SELECT 1
         FROM public.documentos_financiador_tipos t
         WHERE t.obrigatorio
           AND b.tipo = ANY(t.aplica_a)
       )
       AND NOT EXISTS (
         SELECT 1
         FROM public.documentos_financiador_tipos t
         WHERE t.obrigatorio
           AND b.tipo = ANY(t.aplica_a)
           AND NOT EXISTS (
             SELECT 1
             FROM public.documentos_financiador d
             WHERE d.banco_id = b.id
               AND d.tipo_codigo = t.codigo
               AND d.versao = (
                 SELECT max(d_latest.versao)
                 FROM public.documentos_financiador d_latest
                 WHERE d_latest.banco_id = b.id
                   AND d_latest.tipo_codigo = t.codigo
               )
               AND d.estado = 'aceite'
               AND (d.valido_ate IS NULL OR d.valido_ate >= CURRENT_DATE)
           )
       )
    FROM public.bancos_parceiros b
    WHERE b.id = _banco_id
  ), false);
$$;
REVOKE ALL ON FUNCTION public.financiador_documentacao_completa(uuid) FROM PUBLIC, anon, authenticated;

-- Consulta pública autenticada para a UI: a elegibilidade final continua a ser
-- decidida por funções e gatilhos no servidor.
CREATE OR REPLACE FUNCTION public.financiador_pode_financiar(_banco_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT (
    public.tem_papel(auth.uid(), 'admin')
    OR (
      public.tem_papel(auth.uid(), 'banco')
      AND public.banco_do_utilizador(auth.uid()) = _banco_id
    )
  ) THEN
    RAISE EXCEPTION 'Só o responsável associado ou um administrador pode consultar a elegibilidade.';
  END IF;
  RETURN public.financiador_documentacao_completa(_banco_id);
END;
$$;
REVOKE ALL ON FUNCTION public.financiador_pode_financiar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.financiador_pode_financiar(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.financiador_documentacao_estado(_banco_id uuid)
RETURNS TABLE (
  codigo text,
  nome text,
  descricao text,
  categoria text,
  obrigatorio boolean,
  validade_meses integer,
  documento_id uuid,
  estado text,
  valido_ate date,
  versao integer,
  motivo_recusa text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  tipo_instituicao text;
BEGIN
  IF auth.uid() IS NULL OR NOT (
    public.tem_papel(auth.uid(), 'admin')
    OR (
      public.tem_papel(auth.uid(), 'banco')
      AND public.banco_do_utilizador(auth.uid()) = _banco_id
    )
  ) THEN
    RAISE EXCEPTION 'Só o responsável associado ou um administrador pode consultar estes documentos.';
  END IF;

  SELECT b.tipo INTO tipo_instituicao
  FROM public.bancos_parceiros b
  WHERE b.id = _banco_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Instituição financiadora não encontrada.';
  END IF;

  RETURN QUERY
  SELECT
    t.codigo,
    t.nome,
    t.descricao,
    t.categoria,
    t.obrigatorio,
    t.validade_meses,
    d.id,
    CASE
      WHEN d.id IS NULL THEN 'em_falta'
      WHEN d.estado = 'aceite' AND d.valido_ate < CURRENT_DATE THEN 'expirado'
      WHEN d.estado = 'aceite' AND d.valido_ate <= CURRENT_DATE + 30 THEN 'a_expirar'
      ELSE d.estado
    END,
    d.valido_ate,
    d.versao,
    d.motivo_recusa
  FROM public.documentos_financiador_tipos t
  LEFT JOIN LATERAL (
    SELECT doc.*
    FROM public.documentos_financiador doc
    WHERE doc.banco_id = _banco_id
      AND doc.tipo_codigo = t.codigo
    ORDER BY doc.versao DESC, doc.created_at DESC
    LIMIT 1
  ) d ON true
  WHERE t.obrigatorio
    AND tipo_instituicao = ANY(t.aplica_a)
  ORDER BY t.ordem, t.nome;
END;
$$;
REVOKE ALL ON FUNCTION public.financiador_documentacao_estado(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.financiador_documentacao_estado(uuid) TO authenticated;

-- Regista a abertura e devolve apenas o caminho privado para a UI pedir uma
-- URL assinada curta ao Storage.
CREATE OR REPLACE FUNCTION public.registar_acesso_documento_financiador(_documento_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  documento_row public.documentos_financiador%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sessão autenticada obrigatória.';
  END IF;
  SELECT * INTO documento_row
  FROM public.documentos_financiador
  WHERE id = _documento_id;
  IF NOT FOUND OR NOT (
    public.tem_papel(auth.uid(), 'admin')
    OR documento_row.banco_id = public.banco_do_utilizador(auth.uid())
  ) THEN
    RAISE EXCEPTION 'Não tens acesso a este documento institucional.';
  END IF;
  INSERT INTO public.documentos_acessos (documento_id, banco_id, actor_user_id)
  VALUES (documento_row.id, documento_row.banco_id, auth.uid());
  RETURN documento_row.storage_path;
END;
$$;
REVOKE ALL ON FUNCTION public.registar_acesso_documento_financiador(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registar_acesso_documento_financiador(uuid) TO authenticated;

-- Só estes guardas internos acedem à elegibilidade sem expor bypass ao cliente.
CREATE OR REPLACE FUNCTION public.bloquear_decisao_sem_documentacao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.decisao = 'aprovado'
     AND NOT public.financiador_documentacao_completa(NEW.banco_id) THEN
    RAISE EXCEPTION 'Financiamento bloqueado: a licença e todos os documentos obrigatórios têm de estar aceites e válidos.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bloquear_decisao_sem_documentacao ON public.credito_decisoes;
CREATE TRIGGER trg_bloquear_decisao_sem_documentacao
  BEFORE INSERT ON public.credito_decisoes
  FOR EACH ROW EXECUTE FUNCTION public.bloquear_decisao_sem_documentacao();

CREATE OR REPLACE FUNCTION public.bloquear_desembolso_sem_documentacao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.estado IN ('em_curso', 'pago')
     AND NOT public.financiador_documentacao_completa(NEW.banco_id) THEN
    RAISE EXCEPTION 'Desembolso bloqueado: a licença e todos os documentos obrigatórios têm de estar aceites e válidos.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bloquear_desembolso_sem_documentacao ON public.desembolsos;
CREATE TRIGGER trg_bloquear_desembolso_sem_documentacao
  BEFORE INSERT OR UPDATE OF estado ON public.desembolsos
  FOR EACH ROW EXECUTE FUNCTION public.bloquear_desembolso_sem_documentacao();

-- Reserva referências anuais sem colisão e impede alterações manuais que
-- contornem o gerador.
CREATE OR REPLACE FUNCTION public.proteger_referencia_desembolso()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.referencia IS NULL OR btrim(NEW.referencia) = '' THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.referencia, 0));
  IF EXISTS (
    SELECT 1
    FROM public.desembolsos d
    WHERE d.referencia = NEW.referencia
      AND d.id IS DISTINCT FROM NEW.id
  ) THEN
    RAISE EXCEPTION 'A referência de desembolso já está em uso.';
  END IF;
  IF TG_OP = 'INSERT'
     OR NEW.referencia IS DISTINCT FROM OLD.referencia THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.financiador_referencias r
      WHERE r.desembolso_id = NEW.id
        AND r.referencia = NEW.referencia
    ) THEN
      RAISE EXCEPTION 'As referências de desembolso têm de ser geradas no servidor.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_referencia_desembolso ON public.desembolsos;
CREATE TRIGGER trg_proteger_referencia_desembolso
  BEFORE INSERT OR UPDATE OF referencia ON public.desembolsos
  FOR EACH ROW EXECUTE FUNCTION public.proteger_referencia_desembolso();

CREATE OR REPLACE FUNCTION public.gerar_referencia_financiamento(_desembolso_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  desembolso_row public.desembolsos%ROWTYPE;
  referencia_existente text;
  ano_actual integer := EXTRACT(YEAR FROM CURRENT_DATE)::integer;
  numero_actual integer;
  referencia_nova text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sessão autenticada obrigatória.';
  END IF;
  SELECT * INTO desembolso_row
  FROM public.desembolsos
  WHERE id = _desembolso_id
  FOR UPDATE;
  IF NOT FOUND OR NOT (
    public.tem_papel(auth.uid(), 'admin')
    OR (
      public.tem_papel(auth.uid(), 'banco')
      AND desembolso_row.banco_id = public.banco_do_utilizador(auth.uid())
    )
  ) THEN
    RAISE EXCEPTION 'Só o financiador associado ou um administrador pode gerar esta referência.';
  END IF;
  IF NOT public.financiador_documentacao_completa(desembolso_row.banco_id) THEN
    RAISE EXCEPTION 'A instituição não está apta a financiar.';
  END IF;

  SELECT r.referencia INTO referencia_existente
  FROM public.financiador_referencias r
  WHERE r.desembolso_id = _desembolso_id;
  IF referencia_existente IS NOT NULL THEN
    RETURN referencia_existente;
  END IF;
  IF desembolso_row.referencia IS NOT NULL THEN
    RAISE EXCEPTION 'Este desembolso já possui uma referência não gerada por este fluxo.';
  END IF;

  LOOP
    INSERT INTO public.financiador_referencia_contadores (ano, ultimo_numero)
    VALUES (ano_actual, 1)
    ON CONFLICT (ano) DO UPDATE
      SET ultimo_numero = public.financiador_referencia_contadores.ultimo_numero + 1
    RETURNING ultimo_numero INTO numero_actual;
    IF numero_actual > 999999 THEN
      RAISE EXCEPTION 'A sequência anual de referências foi esgotada.';
    END IF;

    referencia_nova := 'APT-' || ano_actual::text || '-' || lpad(numero_actual::text, 6, '0');
    IF NOT EXISTS (
      SELECT 1 FROM public.desembolsos d WHERE d.referencia = referencia_nova
    ) AND NOT EXISTS (
      SELECT 1 FROM public.financiador_referencias r WHERE r.referencia = referencia_nova
    ) THEN
      INSERT INTO public.financiador_referencias
        (desembolso_id, banco_id, ano, numero, referencia)
      VALUES
        (_desembolso_id, desembolso_row.banco_id, ano_actual, numero_actual, referencia_nova);
      UPDATE public.desembolsos
      SET referencia = referencia_nova
      WHERE id = _desembolso_id;
      RETURN referencia_nova;
    END IF;
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.gerar_referencia_financiamento(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gerar_referencia_financiamento(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.referencia_prestacao(_referencia_base text, _numero_parcela integer)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
STRICT
SET search_path = public, pg_temp
AS $$
BEGIN
  IF _referencia_base !~ '^APT-[0-9]{4}-[0-9]{6}$'
     OR _numero_parcela < 1
     OR _numero_parcela > 999999 THEN
    RAISE EXCEPTION 'Referência-base ou número de prestação inválido.';
  END IF;
  RETURN _referencia_base || '-' || lpad(_numero_parcela::text, 2, '0');
END;
$$;
REVOKE ALL ON FUNCTION public.referencia_prestacao(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.referencia_prestacao(text, integer) TO authenticated;

-- V2 separada: mantém intacta a assinatura de decide_giro_credit_request.
-- O gatilho em credito_decisoes também protege chamadas ao RPC antigo.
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
  disbursement_id uuid;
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
    IF NOT public.financiador_documentacao_completa(bank_id) THEN
      RAISE EXCEPTION 'Financiamento bloqueado: a licença e todos os documentos obrigatórios têm de estar aceites e válidos.';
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
    NULLIF(btrim(_observacoes), ''),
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
    PERFORM public.gerar_referencia_financiamento(disbursement_id);
  END IF;

  RETURN decision_id;
END;
$$;
REVOKE ALL ON FUNCTION public.decide_giro_credit_request_v2(uuid, text, text, numeric, integer, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_giro_credit_request_v2(uuid, text, text, numeric, integer, numeric, text) TO authenticated;
