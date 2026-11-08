ALTER TABLE public.documentos_adicionais
  ADD COLUMN IF NOT EXISTS pedido_id uuid REFERENCES public.pedidos_credito(id) ON DELETE SET NULL;

ALTER TABLE public.documentos_adicionais
  ADD CONSTRAINT additional_document_path_belongs_to_owner
  CHECK (split_part(file_path, '/', 1) = user_id::text) NOT VALID;

DROP POLICY IF EXISTS "owners manage their additional documents" ON public.documentos_adicionais;
CREATE POLICY "owners manage their additional documents"
  ON public.documentos_adicionais FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid()
    AND (
      empresa_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.empresas e
        WHERE e.id = documentos_adicionais.empresa_id AND e.user_id = auth.uid()
      )
    )
    AND (
      pedido_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.pedidos_credito p
        WHERE p.id = documentos_adicionais.pedido_id AND p.user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "admin and consented bank view documents" ON public.documentos_adicionais;
CREATE POLICY "admin and consented bank view documents"
  ON public.documentos_adicionais FOR SELECT TO authenticated
  USING (
    public.tem_papel(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1
      FROM public.pedidos_credito p
      WHERE p.id = documentos_adicionais.pedido_id
        AND p.user_id = documentos_adicionais.user_id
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
    JOIN public.pedidos_credito p ON p.id = d.pedido_id AND p.user_id = d.user_id
    WHERE d.file_path = _file_path
      AND split_part(d.file_path, '/', 1) = d.user_id::text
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