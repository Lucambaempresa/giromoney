import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Loader2, Paperclip, RotateCw, Send } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';

const BUCKET = 'pedido-interacoes';
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const FILE_TYPES: Record<string, { mime: string; accepted: string[] }> = {
  pdf: { mime: 'application/pdf', accepted: ['application/pdf'] },
  jpg: { mime: 'image/jpeg', accepted: ['image/jpeg'] },
  jpeg: { mime: 'image/jpeg', accepted: ['image/jpeg'] },
  png: { mime: 'image/png', accepted: ['image/png'] },
  xml: { mime: 'application/xml', accepted: ['application/xml', 'text/xml'] },
  xlsx: {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    accepted: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  },
  csv: { mime: 'text/csv', accepted: ['text/csv', 'application/csv', 'application/vnd.ms-excel'] },
  docx: {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    accepted: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  },
};

type PedidoMensagem = Database['public']['Tables']['pedido_mensagens']['Row'];

function formatarData(value: string) {
  return new Date(value).toLocaleString('pt-AO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ConversaPedido({ pedidoId }: { pedidoId: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [body, setBody] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const seenMessages = useRef<{ pedidoId: string; ids: Set<string> } | null>(null);

  const messagesQuery = useQuery({
    queryKey: ['pedido_mensagens', pedidoId],
    enabled: !!user && !!pedidoId,
    queryFn: async (): Promise<PedidoMensagem[]> => {
      const { data, error } = await supabase
        .from('pedido_mensagens')
        .select('*')
        .eq('pedido_id', pedidoId)
        .order('created_at')
        .order('id');
      if (error) throw error;
      return data ?? [];
    },
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === pedidoId ? previous : undefined,
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
  });
  useEffect(() => {
    if (!messagesQuery.data) return;
    const currentIds = new Set(messagesQuery.data.map(message => message.id));
    if (seenMessages.current?.pedidoId === pedidoId) {
      const newIncoming = messagesQuery.data.filter(message =>
        !seenMessages.current.ids.has(message.id) && message.author_user_id !== user?.id,
      ).length;
      if (newIncoming > 0) {
        toast.info(`${newIncoming} ${newIncoming === 1 ? 'nova mensagem recebida' : 'novas mensagens recebidas'}.`);
      }
    }
    seenMessages.current = { pedidoId, ids: currentIds };
  }, [messagesQuery.data, pedidoId, user?.id]);

  const authorIds = useMemo(
    () => [...new Set((messagesQuery.data ?? []).map(message => message.author_user_id))],
    [messagesQuery.data],
  );
  const authorsQuery = useQuery({
    queryKey: ['pedido_mensagem_autores', authorIds],
    enabled: authorIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('user_id,nome')
        .in('user_id', authorIds);
      if (error) throw error;
      return data ?? [];
    },
  });
  const authorNames = useMemo(
    () => new Map((authorsQuery.data ?? []).map(author => [author.user_id, author.nome])),
    [authorsQuery.data],
  );

  const chooseFile = (selected: File | undefined) => {
    if (!selected) return;
    const extension = selected.name.split('.').pop()?.toLowerCase() ?? '';
    const config = FILE_TYPES[extension];
    if (
      !config
      || selected.size === 0
      || selected.size > MAX_FILE_SIZE
      || (selected.type !== '' && !config.accepted.includes(selected.type))
    ) {
      toast.error('Ficheiro não permitido. Usa PDF, JPG, PNG, XML, XLSX, CSV ou DOCX até 10 MB.');
      return;
    }
    if (selected.name.length > 255) {
      toast.error('O nome do ficheiro não pode exceder 255 caracteres.');
      return;
    }
    setFile(selected);
  };

  const openFile = async (message: PedidoMensagem) => {
    if (!message.file_path || !message.file_name) return;
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(message.file_path, 60, { download: message.file_name });
    if (error || !data) {
      toast.error('Não foi possível abrir o anexo. Tenta novamente.');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  const sendMessage = async () => {
    const trimmedBody = body.trim();
    if (!user || (!trimmedBody && !file)) {
      toast.error('Escreve uma mensagem ou selecciona um documento.');
      return;
    }
    if (trimmedBody.length > 4000) {
      toast.error('A mensagem não pode exceder 4.000 caracteres.');
      return;
    }

    setSending(true);
    let uploadedPath: string | null = null;
    try {
      let fileMetadata: Pick<PedidoMensagem, 'file_name' | 'file_path' | 'file_size' | 'mime_type'> = {
        file_name: null,
        file_path: null,
        file_size: null,
        mime_type: null,
      };

      if (file) {
        const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
        const config = FILE_TYPES[extension];
        if (!config) throw new Error('O tipo de ficheiro deixou de ser válido.');
        uploadedPath = `${pedidoId}/${user.id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from(BUCKET).upload(uploadedPath, file, {
          contentType: config.mime,
          upsert: false,
        });
        if (uploadError) throw uploadError;
        fileMetadata = {
          file_name: file.name,
          file_path: uploadedPath,
          file_size: file.size,
          mime_type: config.mime,
        };
      }

      const { error } = await supabase.from('pedido_mensagens').insert({
        pedido_id: pedidoId,
        author_user_id: user.id,
        body: trimmedBody || null,
        ...fileMetadata,
      });
      if (error) throw error;

      uploadedPath = null;
      setBody('');
      setFile(null);
      if (fileInput.current) fileInput.current.value = '';
      await queryClient.invalidateQueries({ queryKey: ['pedido_mensagens', pedidoId] });
      toast.success('Mensagem enviada.');
    } catch (error) {
      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage.from(BUCKET).remove([uploadedPath]);
        if (cleanupError) {
          console.error('Could not remove orphaned conversation attachment', cleanupError);
          toast.error('A mensagem falhou e não foi possível limpar o anexo enviado. Contacta o suporte.');
          return;
        }
      }
      toast.error(error instanceof Error ? error.message : 'Não foi possível enviar a mensagem.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="space-y-4" aria-label="Conversa institucional">
      <div className="max-h-[28rem] space-y-3 overflow-y-auto rounded-lg border bg-muted/20 p-3" aria-live="polite">
        {messagesQuery.isError ? (
          <div className="flex flex-col items-start gap-2 rounded-lg border border-destructive/30 bg-background p-4 text-sm">
            <p role="alert">Não foi possível carregar a conversa institucional.</p>
            <Button type="button" size="sm" variant="outline" onClick={() => void messagesQuery.refetch()}>
              <RotateCw className="mr-2 h-4 w-4" />Tentar de novo
            </Button>
          </div>
        ) : messagesQuery.isLoading ? (
          <div className="space-y-2" role="status" aria-busy="true">
            {[1, 2, 3].map(item => <div key={item} className="h-14 animate-pulse rounded-lg bg-muted" />)}
            <span className="sr-only">A carregar a conversa</span>
          </div>
        ) : messagesQuery.data?.length ? (
          messagesQuery.data.map(message => (
            <article key={message.id} className="rounded-lg border bg-background p-3">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-semibold">
                  {message.author_user_id === user?.id ? 'Tu' : authorNames.get(message.author_user_id) || 'Participante'}
                </p>
                <time className="text-xs text-muted-foreground" dateTime={message.created_at}>
                  {formatarData(message.created_at)}
                </time>
              </div>
              {message.body && <p className="whitespace-pre-wrap break-words text-sm">{message.body}</p>}
              {message.file_path && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-2 max-w-full"
                  onClick={() => void openFile(message)}
                >
                  <FileText className="mr-2 h-4 w-4 shrink-0" />
                  <span className="truncate">{message.file_name}</span>
                </Button>
              )}
            </article>
          ))
        ) : (
          <p className="py-5 text-center text-sm text-muted-foreground">
            Ainda não há mensagens. Usa este espaço para falar sobre o pedido e partilhar documentos.
          </p>
        )}
      </div>

      {authorsQuery.isError && (
        <p role="alert" className="text-xs text-destructive">Não foi possível carregar os nomes dos participantes.</p>
      )}
      <div className="space-y-3">
        <Textarea
          value={body}
          onChange={event => setBody(event.target.value)}
          placeholder="Escreve uma mensagem sobre este pedido..."
          maxLength={4000}
          rows={3}
          disabled={sending}
          aria-label="Mensagem"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <input
              ref={fileInput}
              type="file"
              className="hidden"
              accept=".pdf,.jpg,.jpeg,.png,.xml,.xlsx,.csv,.docx"
              onChange={event => {
                chooseFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            <Button type="button" variant="outline" size="sm" disabled={sending} onClick={() => fileInput.current?.click()}>
              <Paperclip className="mr-2 h-4 w-4" />Anexar documento
            </Button>
            {file && (
              <span className="truncate text-xs text-muted-foreground" title={file.name}>
                {file.name}
                <button
                  type="button"
                  className="ml-2 underline"
                  onClick={() => setFile(null)}
                  disabled={sending}
                  aria-label="Remover anexo seleccionado"
                >
                  Remover
                </button>
              </span>
            )}
          </div>
          <Button type="button" disabled={sending || (!body.trim() && !file)} onClick={() => void sendMessage()}>
            {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            Enviar
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Anexos privados: PDF, JPG, PNG, XML, XLSX, CSV ou DOCX, até 10 MB. Só as partes do pedido têm acesso enquanto a partilha estiver autorizada.
        </p>
      </div>
    </section>
  );
}
