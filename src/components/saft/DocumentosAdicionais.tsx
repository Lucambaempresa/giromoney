import { useRef, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DocumentoCard } from '@/components/giro/dossier';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useEmpresa } from '@/hooks/useCredito';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { formatDate } from '@/lib/format';
import { Check, Download, FolderUp, Loader2, Paperclip, RotateCw, Trash2 } from 'lucide-react';

const TIPOS = [
  { id: 'modelo_7', label: 'Modelo 7', desc: 'Declaração anual de rendimentos (Imposto Industrial).' },
  { id: 'modelo_1', label: 'Modelo 1', desc: 'Declaração de início / alteração de actividade.' },
  { id: 'certidao_fiscal', label: 'Certidão fiscal', desc: 'Certidão de não dívida emitida pela AGT.' },
  { id: 'extractos', label: 'Extractos bancários', desc: 'Últimos 6 a 12 meses da conta da empresa.' },
  { id: 'alvara', label: 'Alvará comercial', desc: 'Licença de actividade em vigor.' },
  { id: 'proforma', label: 'Proforma do fornecedor', desc: 'Documento comercial para validar uma compra prevista; não é factura fiscal.' },
  { id: 'facturas_fornecedores', label: 'Facturas de fornecedores', desc: 'Comprovativos de compras recentes.' },
];

const BUCKET = 'documentos-adicionais';
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const FILE_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  xml: 'application/xml',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
};

interface DocRow {
  id: string;
  tipo: string;
  file_name: string;
  file_path: string;
  pedido_id: string | null;
  created_at: string;
}

export function DocumentosAdicionais() {
  const { user } = useAuth();
  const empresaQuery = useEmpresa();
  const { data: empresa } = empresaQuery;
  const qc = useQueryClient();
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const { data: docs = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['documentos_adicionais', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('documentos_adicionais')
        .select('id, tipo, file_name, file_path, pedido_id, created_at')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const tiposComDocumento = TIPOS.filter(tipo => docs.some(doc => doc.tipo === tipo.id)).length;
  const progresso = Math.round((tiposComDocumento / TIPOS.length) * 100);

  const enviar = async (tipo: string, file: File) => {
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    const contentType = FILE_TYPES[extension];
    if (!contentType || file.size === 0 || file.size > MAX_FILE_SIZE) {
      toast.error('Ficheiro não permitido. Usa PDF, JPG, PNG, XML, XLSX ou CSV até 10 MB.');
      return;
    }

    setBusy(tipo);
    let uploadedPath: string | null = null;
    try {
      const path = `${user!.id}/${tipo}/${Date.now()}-${file.name.replace(/[^\w.-]/g, '_')}`;
      const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, file, {
        contentType,
        upsert: false,
      });
      if (upErr) throw upErr;
      uploadedPath = path;
      const { error } = await supabase.from('documentos_adicionais').insert({
        user_id: user!.id,
        empresa_id: empresa?.id ?? null,
        tipo,
        file_name: file.name,
        file_path: path,
        file_size: file.size,
        mime_type: contentType,
      });
      if (error) throw error;
      uploadedPath = null;
      toast.success('Documento carregado.');
      qc.invalidateQueries({ queryKey: ['documentos_adicionais'] });
    } catch (e) {
      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage.from(BUCKET).remove([uploadedPath]);
        if (cleanupError) {
          console.error('Could not remove orphaned additional document', cleanupError);
          toast.error('O registo falhou e não foi possível limpar o ficheiro enviado. Contacta o suporte.');
        } else {
          toast.error(e instanceof Error ? e.message : 'Não foi possível carregar o documento.');
        }
      } else {
        toast.error(e instanceof Error ? e.message : 'Não foi possível carregar o documento.');
      }
    } finally {
      setBusy(null);
    }
  };

  const abrir = async (doc: DocRow) => {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(doc.file_path, 300, {
      download: doc.file_name,
    });
    if (error || !data) { toast.error('Não foi possível abrir o ficheiro.'); return; }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  const remover = async (doc: DocRow) => {
    const { error: storageError } = await supabase.storage.from(BUCKET).remove([doc.file_path]);
    if (storageError) { toast.error('Não foi possível remover o ficheiro.'); return; }
    const { error } = await supabase.from('documentos_adicionais').delete().eq('id', doc.id);
    if (error) { toast.error('Não foi possível remover.'); return; }
    toast.success('Documento removido.');
    qc.invalidateQueries({ queryKey: ['documentos_adicionais'] });
  };

  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <FolderUp className="w-4 h-4 text-primary-ink" /> Documentos adicionais
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Opcionais, mas reforçam o teu dossier junto dos bancos parceiros. Ficheiros privados:
          só tu, a Aptus e o banco seleccionado após consentimento activo conseguem ver.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {empresaQuery.isError && (
          <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs text-warning-foreground">
            <p role="alert">
              Não foi possível confirmar os dados da empresa. Podes carregar o ficheiro, mas a associação à empresa pode ficar pendente.
            </p>
            <Button type="button" size="sm" variant="link" onClick={() => void empresaQuery.refetch()}>Tentar de novo</Button>
          </div>
        )}
        {isLoading ? (
          <div className="space-y-2" role="status" aria-busy="true">
            {[1, 2, 3].map(item => <div key={item} className="h-20 animate-pulse rounded-xl bg-muted" />)}
            <span className="sr-only">A carregar documentos adicionais</span>
          </div>
        ) : isError ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 p-4 text-sm">
            <p role="alert">Não foi possível carregar os documentos da empresa.</p>
            <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
              <RotateCw className="mr-2 h-4 w-4" />Tentar de novo
            </Button>
          </div>
        ) : (
          <>
        <div className="rounded-2xl bg-muted/40 p-4">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="font-medium">Documentos adicionados</span>
            <span className="tabular-nums text-muted-foreground">{tiposComDocumento} de {TIPOS.length}</span>
          </div>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label="Progresso dos documentos adicionais"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progresso}
          >
            <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${progresso}%` }} />
          </div>
        </div>
        {TIPOS.map(t => {
          const enviados = docs.filter(d => d.tipo === t.id);
          return (
            <div key={t.id} className="rounded-xl border border-border p-4">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={enviados.length > 0}
                      disabled
                      aria-label={`${t.label}: ${enviados.length > 0 ? 'adicionado' : 'em falta'}`}
                      className="peer sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-border bg-background text-primary-ink peer-checked:border-primary peer-checked:bg-primary/10 peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
                    >
                      {enviados.length > 0 && <Check className="h-3.5 w-3.5" />}
                    </span>
                    {t.label}
                  </label>
                  <p className="text-xs text-muted-foreground mt-0.5">{t.desc}</p>
                </div>
                <Button
                  size="sm" variant="secondary" disabled={busy === t.id}
                  onClick={() => inputs.current[t.id]?.click()}
                >
                  {busy === t.id
                    ? <><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> A carregar</>
                    : <><Paperclip className="w-4 h-4" aria-hidden="true" /> Adicionar documento</>}
                </Button>
                <input
                  ref={el => { inputs.current[t.id] = el; }}
                  type="file" className="hidden" disabled={busy === t.id}
                  accept=".pdf,.jpg,.jpeg,.png,.xml,.xlsx,.csv"
                  onChange={e => { const f = e.target.files?.[0]; if (f) enviar(t.id, f); e.target.value = ''; }}
                />
              </div>

              {enviados.length > 0 && (
                <div className="mt-3 space-y-2 border-t pt-3">
                  {enviados.map(d => (
                    <DocumentoCard
                      key={d.id}
                      tipo={t.id === 'certidao_fiscal' ? 'certidao' : t.id === 'proforma' ? 'proforma' : 'outro'}
                      nome={d.file_name}
                      data={formatDate(d.created_at)}
                      autor="tu"
                      estado="em_validacao"
                      acao={
                        <div className="flex items-center gap-1">
                          <Button size="icon" variant="ghost" onClick={() => abrir(d)} aria-label={`Abrir ${d.file_name}`}>
                            <Download className="h-4 w-4" aria-hidden="true" />
                          </Button>
                          <Button size="icon" variant="ghost" onClick={() => remover(d)} disabled={Boolean(d.pedido_id)} aria-label={`Remover ${d.file_name}`} title={d.pedido_id ? 'Revoga o acesso ao pedido antes de remover' : 'Remover documento'}>
                            <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                          </Button>
                        </div>
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
          </>
        )}
      </CardContent>
    </Card>
  );
}
