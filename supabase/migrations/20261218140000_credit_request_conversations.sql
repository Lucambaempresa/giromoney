CREATE TABLE public.pedido_mensagens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id uuid NOT NULL REFERENCES public.pedidos_credito(id) ON DELETE CASCADE,
  author_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body text,
  file_name text,
  file_path text,
  file_size bigint,
  mime_type text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (body IS NOT NULL AND length(btrim(body)) BETWEEN 1 AND 4000)
    OR (body IS NULL AND file_path IS NOT NULL)
  ),
  CHECK (
    (file_path IS NULL AND file_name IS NULL AND file_size IS NULL AND mime_type IS NULL)
    OR (
      file_path IS NOT NULL
      AND file_name IS NOT NULL
      AND file_size IS NOT NULL
      AND mime_type IS NOT NULL
      AND length(btrim(file_name)) BETWEEN 1 AND 255
      AND file_size BETWEEN 1 AND 10485760
      AND mime_type IN (
        'application/pdf',
        'image/jpeg',
        'image/png',
        'application/xml',
        'text/xml',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/csv',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      )
    )
  ),
  CHECK (
    file_path IS NULL
    OR (
      split_part(file_path, '/', 1) = pedido_id::text
      AND split_part(file_path, '/', 2) = author_user_id::text
    )
  ),
  UNIQUE (file_path)
);

CREATE INDEX pedido_mensagens_pedido_created_idx
  ON public.pedido_mensagens (pedido_id, created_at, id);

ALTER TABLE public.pedido_mensagens ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.pedido_mensagens TO authenticated;
GRANT INSERT (pedido_id, author_user_id, body, file_name, file_path, file_size, mime_type)
  ON public.pedido_mensagens TO authenticated;

CREATE POLICY "Participantes leem mensagens com consentimento activo"
  ON public.pedido_mensagens FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.pedidos_credito p
      WHERE p.id = pedido_mensagens.pedido_id
        AND p.banco_id IS NOT NULL
        AND public.has_active_bank_consent(p.user_id, p.banco_id, p.id)
        AND (
          p.user_id = auth.uid()
          OR p.banco_id = public.banco_do_utilizador(auth.uid())
        )
    )
  );

CREATE POLICY "Participantes enviam mensagens com consentimento activo"
  ON public.pedido_mensagens FOR INSERT TO authenticated
  WITH CHECK (
    author_user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.pedidos_credito p
      WHERE p.id = pedido_mensagens.pedido_id
        AND p.banco_id IS NOT NULL
        AND public.has_active_bank_consent(p.user_id, p.banco_id, p.id)
        AND (
          p.user_id = auth.uid()
          OR p.banco_id = public.banco_do_utilizador(auth.uid())
        )
    )
  );

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'pedido-interacoes',
  'pedido-interacoes',
  false,
  10485760,
  ARRAY[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'application/xml',
    'text/xml',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 10485760,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "Participantes leem anexos com consentimento activo"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'pedido-interacoes'
    AND EXISTS (
      SELECT 1
      FROM public.pedidos_credito p
      WHERE p.id::text = split_part(storage.objects.name, '/', 1)
        AND p.banco_id IS NOT NULL
        AND public.has_active_bank_consent(p.user_id, p.banco_id, p.id)
        AND (
          p.user_id = auth.uid()
          OR p.banco_id = public.banco_do_utilizador(auth.uid())
        )
    )
  );

CREATE POLICY "Participantes carregam os seus anexos com consentimento activo"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'pedido-interacoes'
    AND split_part(storage.objects.name, '/', 2) = auth.uid()::text
    AND EXISTS (
      SELECT 1
      FROM public.pedidos_credito p
      WHERE p.id::text = split_part(storage.objects.name, '/', 1)
        AND p.banco_id IS NOT NULL
        AND public.has_active_bank_consent(p.user_id, p.banco_id, p.id)
        AND (
          p.user_id = auth.uid()
          OR p.banco_id = public.banco_do_utilizador(auth.uid())
        )
    )
  );

CREATE POLICY "Autores removem anexos órfãos com consentimento activo"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'pedido-interacoes'
    AND split_part(storage.objects.name, '/', 2) = auth.uid()::text
    AND EXISTS (
      SELECT 1
      FROM public.pedidos_credito p
      WHERE p.id::text = split_part(storage.objects.name, '/', 1)
        AND p.banco_id IS NOT NULL
        AND public.has_active_bank_consent(p.user_id, p.banco_id, p.id)
        AND (
          p.user_id = auth.uid()
          OR p.banco_id = public.banco_do_utilizador(auth.uid())
        )
    )
  );
