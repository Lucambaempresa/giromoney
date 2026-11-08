ALTER TABLE public.saft_uploads
  ADD COLUMN IF NOT EXISTS pedido_id uuid REFERENCES public.pedidos_credito(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS revisado_por uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS revisado_em timestamptz,
  ADD COLUMN IF NOT EXISTS validacao_notas text;

ALTER TABLE public.saft_uploads
  ADD CONSTRAINT saft_upload_path_belongs_to_owner
  CHECK (file_path IS NULL OR split_part(file_path, '/', 1) = user_id::text) NOT VALID;

DROP POLICY IF EXISTS "users view own saft uploads" ON public.saft_uploads;
CREATE POLICY "owners admins and consented banks read saft summaries"
  ON public.saft_uploads FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.tem_papel(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.pedidos_credito p
      WHERE p.id = saft_uploads.pedido_id
        AND p.user_id = saft_uploads.user_id
        AND p.banco_id = public.banco_do_utilizador(auth.uid())
        AND saft_uploads.estado = 'validado'
        AND public.has_active_bank_consent(p.user_id, p.banco_id, p.id)
    )
  );

GRANT UPDATE (pedido_id, estado, validacao_notas) ON public.saft_uploads TO authenticated;

CREATE POLICY "owners attach own saft to their requests"
  ON public.saft_uploads FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid()
    AND (
      pedido_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.pedidos_credito p
        WHERE p.id = saft_uploads.pedido_id AND p.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "admins validate saft uploads"
  ON public.saft_uploads FOR UPDATE TO authenticated
  USING (public.tem_papel(auth.uid(), 'admin'))
  WITH CHECK (public.tem_papel(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.enforce_saft_review_and_request_scope()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.pedido_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.pedidos_credito p
    WHERE p.id = NEW.pedido_id AND p.user_id = NEW.user_id
  ) THEN
    RAISE EXCEPTION 'O SAF-T só pode ser associado a um pedido da mesma empresa.';
  END IF;

  IF NEW.estado IS DISTINCT FROM OLD.estado THEN
    IF NOT public.tem_papel(auth.uid(), 'admin') THEN
      RAISE EXCEPTION 'Só a administração pode validar ou rejeitar um SAF-T.';
    END IF;
    IF NEW.estado = 'validado' THEN
      RAISE EXCEPTION 'A validação criptográfica SAF-T ainda não está disponível; a revisão manual não pode validar fiscalmente o ficheiro.';
    END IF;
    NEW.revisado_por := auth.uid();
    NEW.revisado_em := now();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enforce_saft_review_and_request_scope
  BEFORE UPDATE ON public.saft_uploads
  FOR EACH ROW EXECUTE FUNCTION public.enforce_saft_review_and_request_scope();

CREATE OR REPLACE FUNCTION public.bank_can_view_saft_file(_file_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.saft_uploads s
    JOIN public.pedidos_credito p ON p.id = s.pedido_id AND p.user_id = s.user_id
    WHERE s.file_path = _file_path
      AND split_part(s.file_path, '/', 1) = s.user_id::text
      AND s.estado = 'validado'
      AND p.banco_id = public.banco_do_utilizador(auth.uid())
      AND public.has_active_bank_consent(p.user_id, p.banco_id, p.id)
  )
$$;

REVOKE ALL ON FUNCTION public.bank_can_view_saft_file(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bank_can_view_saft_file(text) TO authenticated, service_role;

CREATE POLICY "consented banks read validated saft files"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'saft'
    AND public.bank_can_view_saft_file(name)
  );