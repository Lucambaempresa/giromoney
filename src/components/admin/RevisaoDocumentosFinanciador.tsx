import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Eye, FileText, Loader2, RotateCw, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { formatDate } from '@/lib/format';
import type { Database } from '@/integrations/supabase/types';

const BUCKET = 'financiadores-docs';
const PAGE_SIZE = 500;

type DocumentoInstituicao = Database['public']['Tables']['documentos_financiador']['Row'];

function isBackendPending(error: unknown) {
  if (!error || typeof error !== 'object') return false;
  const record = error as { code?: unknown; message?: unknown };
  const code = typeof record.code === 'string' ? record.code : '';
  const message = typeof record.message === 'string' ? record.message.toLowerCase() : '';
  return ['PGRST202', 'PGRST205', '42P01', '42883'].includes(code)
    || message.includes('bucket not found');
}

function stateLabel(state: string) {
  return state === 'submetido' ? 'Submetido' : 'Em revisão';
}

export function RevisaoDocumentosFinanciador() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedDocument, setSelectedDocument] = useState<DocumentoInstituicao | null>(null);
  const [refusalReason, setRefusalReason] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [stateFilter, setStateFilter] = useState('todos');
  const [bankFilter, setBankFilter] = useState('todos');

  const documentsQuery = useQuery({
    queryKey: ['admin_documentos_financiador'],
    queryFn: async () => {
      const documents: DocumentoInstituicao[] = [];
      for (let from = 0; ; from += PAGE_SIZE) {
        const { data, error } = await supabase
          .from('documentos_financiador')
          .select('*')
          .in('estado', ['submetido', 'em_revisao'])
          .order('created_at', { ascending: true })
          .range(from, from + PAGE_SIZE - 1);
        if (error) {
          if (isBackendPending(error)) console.error('Financier document review backend is not active', error);
          throw error;
        }
        documents.push(...(data ?? []));
        if ((data ?? []).length < PAGE_SIZE) break;
      }

      const [typesResult, banksResult] = await Promise.all([
        supabase.from('documentos_financiador_tipos').select('codigo,nome').order('nome'),
        supabase.from('bancos_parceiros').select('id,nome').order('nome'),
      ]);
      const lookupError = typesResult.error || banksResult.error;
      if (lookupError) {
        if (isBackendPending(lookupError)) console.error('Financier document review lookup backend is not active', lookupError);
        throw lookupError;
      }
      return {
        documents,
        typeNames: new Map((typesResult.data ?? []).map(type => [type.codigo, type.nome])),
        bankNames: new Map((banksResult.data ?? []).map(bank => [bank.id, bank.nome])),
      };
    },
    placeholderData: previous => previous,
  });

  const visibleDocuments = useMemo(
    () => (documentsQuery.data?.documents ?? []).filter(document =>
      (stateFilter === 'todos' || document.estado === stateFilter)
      && (bankFilter === 'todos' || document.banco_id === bankFilter),
    ),
    [bankFilter, documentsQuery.data?.documents, stateFilter],
  );
  const bankOptions = useMemo(() => {
    const bankIds = [...new Set((documentsQuery.data?.documents ?? []).map(document => document.banco_id))];
    return bankIds.map(id => ({
      id,
      name: documentsQuery.data?.bankNames.get(id) ?? `Instituição ${id}`,
    }));
  }, [documentsQuery.data?.bankNames, documentsQuery.data?.documents]);

  const openDocument = async (document: DocumentoInstituicao, download: boolean) => {
    const { data: path, error: accessError } = await supabase.rpc('registar_acesso_documento_financiador', {
      _documento_id: document.id,
    });
    if (accessError || !path) {
      if (isBackendPending(accessError)) console.error('Financier document access logging is not active', accessError);
      toast.error(isBackendPending(accessError)
        ? 'Funcionalidade a aguardar activação no Supabase.'
        : 'Não foi possível registar o acesso ao documento. Tenta novamente.');
      return;
    }
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(
      path,
      120,
      download ? { download: document.nome_ficheiro } : undefined,
    );
    if (error || !data) {
      toast.error('Não foi possível abrir o documento. Tenta novamente.');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  const review = async (decision: 'aceite' | 'recusado') => {
    if (!selectedDocument || !user) return;
    const reason = refusalReason.trim();
    if (decision === 'recusado' && !reason) {
      toast.error('Indica o motivo da recusa.');
      return;
    }
    setReviewing(true);
    const { error } = await supabase
      .from('documentos_financiador')
      .update({
        estado: decision,
        motivo_recusa: decision === 'recusado' ? reason : null,
        revisto_por: user.id,
        revisto_em: new Date().toISOString(),
      })
      .eq('id', selectedDocument.id);
    if (error) {
      if (isBackendPending(error)) {
        console.error('Financier document review backend is not active', error);
        toast.error('Funcionalidade a aguardar activação no Supabase.');
      } else {
        toast.error(error.message || 'Não foi possível guardar a revisão.');
      }
      setReviewing(false);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ['admin_documentos_financiador'] });
    setReviewing(false);
    setSelectedDocument(null);
    setRefusalReason('');
    toast.success(decision === 'aceite' ? 'Documento aceite.' : 'Documento recusado. A instituição será notificada.');
  };

  if (documentsQuery.isLoading) {
    return (
      <Card>
        <CardHeader><CardTitle className="text-sm">Documentos de financiadores por rever</CardTitle></CardHeader>
        <CardContent className="space-y-3" role="status" aria-busy="true">
          {[1, 2, 3].map(item => <div key={item} className="h-20 animate-pulse motion-reduce:animate-none rounded-lg bg-muted" />)}
          <span className="sr-only">A carregar documentos para revisão</span>
        </CardContent>
      </Card>
    );
  }

  if (documentsQuery.isError) {
    const pending = isBackendPending(documentsQuery.error);
    return (
      <Card className={pending ? 'border-warning/40' : 'border-destructive/30'}>
        <CardHeader><CardTitle className="text-sm">Documentos de financiadores por rever</CardTitle></CardHeader>
        <CardContent className="flex flex-col items-start gap-3">
          <p role="alert" className="text-sm text-muted-foreground">
            {pending
              ? 'Funcionalidade a aguardar activação no Supabase. A migração proposta ainda não foi aplicada.'
              : 'Não foi possível carregar a fila de revisão.'}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => void documentsQuery.refetch()}>
            <RotateCw className="mr-2 h-4 w-4" />Tentar de novo
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <ShieldCheck className="h-4 w-4 text-primary-ink" aria-hidden="true" />
            Documentos de financiadores por rever ({documentsQuery.data.documents.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="filtro-estado-documentos">Estado</Label>
              <select
                id="filtro-estado-documentos"
                value={stateFilter}
                onChange={event => setStateFilter(event.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="todos">Todos por rever</option>
                <option value="submetido">Submetidos</option>
                <option value="em_revisao">Em revisão</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="filtro-instituicao-documentos">Instituição</Label>
              <select
                id="filtro-instituicao-documentos"
                value={bankFilter}
                onChange={event => setBankFilter(event.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="todos">Todas as instituições</option>
                {bankOptions.map(bank => <option key={bank.id} value={bank.id}>{bank.name}</option>)}
              </select>
            </div>
          </div>

          {visibleDocuments.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              Não há documentos pendentes de revisão com estes filtros.
            </p>
          ) : visibleDocuments.map(document => (
            <article key={document.id} className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <FileText className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-medium">{documentsQuery.data.typeNames.get(document.tipo_codigo) ?? document.tipo_codigo}</p>
                  <p className="text-sm text-muted-foreground">
                    {documentsQuery.data.bankNames.get(document.banco_id) ?? `Instituição ${document.banco_id}`}
                  </p>
                  <p className="mt-1 truncate text-xs text-muted-foreground" title={document.nome_ficheiro}>
                    {document.nome_ficheiro} · Versão {document.versao} · {Math.ceil(document.tamanho / 1024)} KB
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Submetido {formatDate(document.created_at)}
                    {document.valido_ate ? ` · Válido até ${formatDate(document.valido_ate)}` : ''}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{stateLabel(document.estado)}</Badge>
                <Button type="button" size="sm" variant="outline" onClick={() => void openDocument(document, false)}>
                  <Eye className="mr-2 h-4 w-4" />Pré-visualizar
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => void openDocument(document, true)}>
                  <Download className="mr-2 h-4 w-4" />Descarregar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setSelectedDocument(document);
                    setRefusalReason('');
                  }}
                >
                  Rever
                </Button>
              </div>
            </article>
          ))}
        </CardContent>
      </Card>

      <Dialog open={!!selectedDocument} onOpenChange={open => {
        if (!open && !reviewing) setSelectedDocument(null);
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rever documento institucional</DialogTitle>
          </DialogHeader>
          {selectedDocument && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                {documentsQuery.data.typeNames.get(selectedDocument.tipo_codigo) ?? selectedDocument.tipo_codigo}
                {' · '}
                {documentsQuery.data.bankNames.get(selectedDocument.banco_id) ?? `Instituição ${selectedDocument.banco_id}`}
              </p>
              <p className="text-sm">
                {selectedDocument.nome_ficheiro} · Versão {selectedDocument.versao}
              </p>
              <div className="space-y-2">
                <Label htmlFor="motivo-recusa-documento">Motivo (obrigatório ao recusar)</Label>
                <Textarea
                  id="motivo-recusa-documento"
                  value={refusalReason}
                  onChange={event => setRefusalReason(event.target.value)}
                  maxLength={2000}
                  rows={3}
                />
              </div>
            </div>
          )}
          <DialogFooter className="flex-wrap">
            <Button type="button" variant="outline" onClick={() => selectedDocument && void openDocument(selectedDocument, false)}>
              <Eye className="mr-2 h-4 w-4" />Abrir
            </Button>
            <Button type="button" variant="outline" onClick={() => setSelectedDocument(null)} disabled={reviewing}>
              Cancelar
            </Button>
            <Button type="button" variant="destructive" onClick={() => void review('recusado')} disabled={reviewing || !refusalReason.trim()}>
              Recusar
            </Button>
            <Button type="button" onClick={() => void review('aceite')} disabled={reviewing}>
              {reviewing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Aceitar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
