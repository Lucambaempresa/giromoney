import { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle2, Download, Eye, FileText, Loader2, RotateCw, Upload } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import type { Database } from '@/integrations/supabase/types';
import { formatDate } from '@/lib/format';

const BUCKET = 'financiadores-docs';
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const FILE_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

type TipoDocumento = Database['public']['Tables']['documentos_financiador_tipos']['Row'];
type DocumentoInstituicao = Database['public']['Tables']['documentos_financiador']['Row'];
type EstadoDocumento = Database['public']['Functions']['financiador_documentacao_estado']['Returns'][number];

const formularioSchema = z.object({
  tipo_codigo: z.string().min(1, 'Escolhe o tipo de documento.'),
  emitido_em: z.string().optional(),
  valido_ate: z.string().optional(),
}).superRefine((value, context) => {
  if (value.emitido_em && value.valido_ate && value.valido_ate < value.emitido_em) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['valido_ate'],
      message: 'A validade não pode ser anterior à data de emissão.',
    });
  }
});

type FormularioUpload = z.infer<typeof formularioSchema>;

function isBackendPending(error: unknown) {
  if (!error || typeof error !== 'object') return false;
  const record = error as { code?: unknown; message?: unknown };
  const code = typeof record.code === 'string' ? record.code : '';
  const message = typeof record.message === 'string' ? record.message.toLowerCase() : '';
  return ['PGRST202', 'PGRST205', '42P01', '42883'].includes(code)
    || message.includes('bucket not found');
}

function stateLabel(state: string) {
  const labels: Record<string, string> = {
    em_falta: 'Em falta',
    submetido: 'Submetido',
    em_revisao: 'Em revisão',
    aceite: 'Aceite',
    recusado: 'Recusado',
    expirado: 'Expirado',
    a_expirar: 'A expirar',
  };
  return labels[state] ?? state.replace(/_/g, ' ');
}

function stateClass(state: string) {
  if (state === 'aceite') return 'border-primary/30 bg-primary/10 text-primary-ink';
  if (state === 'a_expirar' || state === 'em_revisao' || state === 'submetido') {
    return 'border-warning/30 bg-warning/10 text-warning-foreground';
  }
  if (state === 'recusado' || state === 'expirado') return 'border-destructive/30 bg-destructive/10 text-destructive';
  return 'border-muted bg-muted text-muted-foreground';
}

export function DocumentosInstituicao({
  bancoId,
  tipoInstituicao,
}: {
  bancoId: string;
  tipoInstituicao: string;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [initialType, setInitialType] = useState('');
  const queryKey = ['documentos_financiador', bancoId];

  const documentsQuery = useQuery({
    queryKey,
    enabled: !!bancoId,
    queryFn: async () => {
      const [typesResult, documentsResult, statusResult, eligibilityResult] = await Promise.all([
        supabase.from('documentos_financiador_tipos').select('*').order('ordem').order('nome'),
        supabase.from('documentos_financiador').select('*').eq('banco_id', bancoId)
          .order('versao', { ascending: false }).order('created_at', { ascending: false }),
        supabase.rpc('financiador_documentacao_estado', { _banco_id: bancoId }),
        supabase.rpc('financiador_pode_financiar', { _banco_id: bancoId }),
      ]);
      const error = typesResult.error || documentsResult.error || statusResult.error || eligibilityResult.error;
      if (error) {
        if (isBackendPending(error)) console.error('Financier document backend is not active', error);
        throw error;
      }
      return {
        types: (typesResult.data ?? []).filter(type => type.aplica_a.includes(tipoInstituicao)),
        documents: documentsResult.data ?? [],
        status: statusResult.data ?? [],
        canFinance: eligibilityResult.data === true,
      };
    },
    placeholderData: previous => previous,
  });

  const types = documentsQuery.data?.types;
  const requiredTypes = useMemo(() => (types ?? []).filter(type => type.obrigatorio), [types]);
  const recommendedTypes = useMemo(() => (types ?? []).filter(type => !type.obrigatorio), [types]);
  const latestDocuments = useMemo(() => {
    const latest = new Map<string, DocumentoInstituicao>();
    for (const document of documentsQuery.data?.documents ?? []) {
      if (!latest.has(document.tipo_codigo)) latest.set(document.tipo_codigo, document);
    }
    return latest;
  }, [documentsQuery.data?.documents]);
  const serverStatus = useMemo(
    () => new Map((documentsQuery.data?.status ?? []).map(item => [item.codigo, item])),
    [documentsQuery.data?.status],
  );
  const requiredStatuses = (documentsQuery.data?.status ?? []).filter(item => item.obrigatorio);
  const acceptedCount = requiredStatuses.filter(item =>
    item.estado === 'aceite' || item.estado === 'a_expirar',
  ).length;
  const requiredCount = documentsQuery.data ? requiredStatuses.length : requiredTypes.length;
  const progress = requiredCount > 0 ? (acceptedCount / requiredCount) * 100 : 0;
  const missingDocuments = requiredStatuses.filter(item =>
    item.estado !== 'aceite' && item.estado !== 'a_expirar',
  );

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setError,
    formState: { errors },
  } = useForm<FormularioUpload>({
    resolver: zodResolver(formularioSchema),
    defaultValues: { tipo_codigo: '', emitido_em: '', valido_ate: '' },
  });
  const chosenType = types?.find(type => type.codigo === watch('tipo_codigo'));

  const openUpload = (typeCode: string) => {
    setInitialType(typeCode);
    reset({ tipo_codigo: typeCode, emitido_em: '', valido_ate: '' });
    setSelectedFile(null);
    setDialogOpen(true);
  };

  const chooseFile = (file: File | undefined) => {
    if (!file) return;
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    const expectedMime = FILE_TYPES[extension];
    if (!expectedMime || file.size < 1 || file.size > MAX_FILE_SIZE || (file.type && file.type !== expectedMime)) {
      toast.error('Ficheiro não permitido. Usa PDF, JPG ou PNG até 10 MB.');
      return;
    }
    if (file.name.length > 255) {
      toast.error('O nome do ficheiro não pode exceder 255 caracteres.');
      return;
    }
    setSelectedFile(file);
  };

  const uploadDocument = async (values: FormularioUpload) => {
    if (!user || !selectedFile) {
      toast.error('Escolhe um documento antes de submeter.');
      return;
    }
    if (chosenType?.validade_meses && (!values.emitido_em || !values.valido_ate)) {
      if (!values.emitido_em) setError('emitido_em', { message: 'Indica a data de emissão.' });
      if (!values.valido_ate) setError('valido_ate', { message: 'Indica a data de validade.' });
      return;
    }

    const extension = selectedFile.name.split('.').pop()?.toLowerCase() ?? '';
    const mime = FILE_TYPES[extension];
    if (!mime) {
      toast.error('O tipo do documento deixou de ser válido.');
      return;
    }
    const safeName = selectedFile.name.replace(/[^\w.-]/g, '_');
    const storagePath = `${bancoId}/${values.tipo_codigo}/${crypto.randomUUID()}-${safeName}`;
    setUploading(true);
    let uploadedPath: string | null = null;
    try {
      const { error: uploadError } = await supabase.storage.from(BUCKET).upload(storagePath, selectedFile, {
        contentType: mime,
        upsert: false,
      });
      if (uploadError) throw uploadError;
      uploadedPath = storagePath;

      const { error: insertError } = await supabase.from('documentos_financiador').insert({
        banco_id: bancoId,
        tipo_codigo: values.tipo_codigo,
        storage_path: storagePath,
        nome_ficheiro: selectedFile.name,
        tamanho: selectedFile.size,
        mime,
        emitido_em: values.emitido_em || null,
        valido_ate: values.valido_ate || null,
        submetido_por: user.id,
      });
      if (insertError) throw insertError;

      uploadedPath = null;
      await queryClient.invalidateQueries({ queryKey });
      setDialogOpen(false);
      setSelectedFile(null);
      reset({ tipo_codigo: initialType, emitido_em: '', valido_ate: '' });
      toast.success('Documento submetido para revisão.');
    } catch (error) {
      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage.from(BUCKET).remove([uploadedPath]);
        if (cleanupError) {
          console.error('Could not remove orphaned financier document upload', cleanupError);
          toast.error('O registo falhou e não foi possível limpar o ficheiro enviado. Contacta a Aptus.');
          return;
        }
      }
      if (isBackendPending(error)) {
        console.error('Financier document backend is not active', error);
        toast.error('Funcionalidade a aguardar activação no Supabase.');
      } else {
        toast.error(error instanceof Error ? error.message : 'Não foi possível submeter o documento.');
      }
    } finally {
      setUploading(false);
    }
  };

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

  const renderDocument = (type: TipoDocumento, required: boolean) => {
    const document = latestDocuments.get(type.codigo);
    const status = required
      ? serverStatus.get(type.codigo)?.estado ?? (document?.estado ?? 'em_falta')
      : document?.estado ?? 'em_falta';
    const formattedStatus = status === 'aceite' && document?.valido_ate
      ? (() => {
        const today = new Date().toISOString().slice(0, 10);
        const inThirtyDays = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        if (document.valido_ate < today) return 'expirado';
        if (document.valido_ate <= inThirtyDays) return 'a_expirar';
        return status;
      })()
      : status;
    return (
      <article key={type.codigo} className="space-y-3 border-t border-border py-4 first:border-t-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-medium">{type.nome}</h3>
              <Badge variant="outline" className={stateClass(formattedStatus)}>{stateLabel(formattedStatus)}</Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{type.descricao}</p>
            {document && (
              <p className="mt-1 text-xs text-muted-foreground">
                Versão {document.versao} · Submetido {formatDate(document.created_at)}
                {document.valido_ate ? ` · Válido até ${formatDate(document.valido_ate)}` : ''}
              </p>
            )}
            {required && serverStatus.get(type.codigo)?.motivo_recusa && (
              <p className="mt-2 text-sm text-destructive">Motivo da recusa: {serverStatus.get(type.codigo)?.motivo_recusa}</p>
            )}
            {type.validade_meses ? (
              <p className="mt-1 text-xs text-muted-foreground">Prazo de validade configurado: {type.validade_meses} meses.</p>
            ) : (
              <p className="mt-1 text-xs text-muted-foreground">Sem prazo padrão de validade configurado.</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {document && (
              <>
                <Button type="button" size="sm" variant="outline" onClick={() => void openDocument(document, false)}>
                  <Eye className="mr-2 h-4 w-4" />Abrir
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => void openDocument(document, true)}>
                  <Download className="mr-2 h-4 w-4" />Descarregar
                </Button>
              </>
            )}
            <Button type="button" size="sm" onClick={() => openUpload(type.codigo)}>
              <Upload className="mr-2 h-4 w-4" />{document ? 'Substituir' : 'Carregar'}
            </Button>
          </div>
        </div>
      </article>
    );
  };

  if (documentsQuery.isLoading) {
    return (
      <section className="space-y-4" aria-label="Documentos da instituição">
        {[1, 2, 3].map(item => (
          <div key={item} className="h-28 animate-pulse motion-reduce:animate-none rounded-xl bg-muted" />
        ))}
        <span className="sr-only">A carregar documentos institucionais</span>
      </section>
    );
  }

  if (documentsQuery.isError) {
    return (
      <Card className={isBackendPending(documentsQuery.error) ? 'border-warning/40' : 'border-destructive/30'}>
        <CardContent className="flex flex-col items-start gap-3 p-6">
          <AlertTriangle className="h-5 w-5 text-warning-foreground" aria-hidden="true" />
          <div>
            <h2 className="font-semibold">
              {isBackendPending(documentsQuery.error) ? 'Funcionalidade a aguardar activação' : 'Não foi possível carregar os documentos'}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {isBackendPending(documentsQuery.error)
                ? 'A proposta de base de dados ainda não foi aplicada no Supabase.'
                : 'Verifica a ligação e tenta novamente.'}
            </p>
          </div>
          <Button type="button" variant="outline" onClick={() => void documentsQuery.refetch()}>
            <RotateCw className="mr-2 h-4 w-4" />Tentar de novo
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <section className="space-y-5" aria-labelledby="documentos-instituicao-titulo">
      <Card>
        <CardHeader>
          <CardTitle id="documentos-instituicao-titulo" className="flex items-center gap-2 text-base">
            <FileText className="h-4 w-4" aria-hidden="true" />Documentos da instituição
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">
                {documentsQuery.data.canFinance ? 'Apto a financiar' : 'Financiamento bloqueado'}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {acceptedCount} de {requiredCount} documentos obrigatórios aceites e válidos.
              </p>
            </div>
            <Badge variant="outline" className={documentsQuery.data.canFinance
              ? 'border-primary/30 bg-primary/10 text-primary-ink'
              : 'border-destructive/30 bg-destructive/10 text-destructive'}>
              {documentsQuery.data.canFinance ? <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> : <AlertTriangle className="mr-1 h-3.5 w-3.5" />}
              {documentsQuery.data.canFinance ? 'Apto a financiar' : 'Financiamento bloqueado'}
            </Badge>
          </div>
          <Progress value={progress} aria-label={`${acceptedCount} de ${requiredCount} documentos obrigatórios aceites`} />
          {!documentsQuery.data.canFinance && (
            <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm">
              <p className="font-medium">Para desbloquear o financiamento:</p>
              {missingDocuments.length ? (
                <ul className="mt-2 list-inside list-disc text-muted-foreground">
                  {missingDocuments.map(item => <li key={item.codigo}>{item.nome}: {stateLabel(item.estado)}</li>)}
                </ul>
              ) : (
                <p className="mt-1 text-muted-foreground">Confirma a licença e a activação da instituição com a Aptus.</p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Obrigatórios</CardTitle></CardHeader>
        <CardContent>
          {requiredTypes.length ? requiredTypes.map(type => renderDocument(type, true)) : (
            <p className="text-sm text-muted-foreground">Não há tipos obrigatórios configurados para esta instituição.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Recomendados</CardTitle></CardHeader>
        <CardContent>
          {recommendedTypes.length ? recommendedTypes.map(type => renderDocument(type, false)) : (
            <p className="text-sm text-muted-foreground">Não há documentos recomendados configurados.</p>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={open => {
        if (!uploading) setDialogOpen(open);
      }}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{latestDocuments.has(chosenType?.codigo ?? initialType) ? 'Substituir documento institucional' : 'Carregar documento institucional'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit(uploadDocument)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="tipo-documento-financiador">Tipo de documento</Label>
              <select id="tipo-documento-financiador" {...register('tipo_codigo')} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Escolhe um tipo</option>
                {(types ?? []).map(type => (
                  <option key={type.codigo} value={type.codigo}>
                    {type.nome}{type.obrigatorio ? ' · Obrigatório' : ' · Recomendado'}
                  </option>
                ))}
              </select>
              {errors.tipo_codigo && <p className="text-sm text-destructive">{errors.tipo_codigo.message}</p>}
              {chosenType && <p className="text-sm text-muted-foreground">{chosenType.descricao}</p>}
            </div>

            <div
              className={`rounded-xl border border-dashed p-5 text-center transition-colors ${dragging ? 'border-primary bg-primary/5' : 'border-border'}`}
              onDragOver={event => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={event => {
                event.preventDefault();
                setDragging(false);
                chooseFile(event.dataTransfer.files[0]);
              }}
            >
              <input
                ref={fileInput}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                className="sr-only"
                onChange={event => {
                  chooseFile(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
              <FileText className="mx-auto h-7 w-7 text-muted-foreground" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium">{selectedFile?.name ?? 'Arrasta um ficheiro ou selecciona-o'}</p>
              <p className="mt-1 text-xs text-muted-foreground">PDF, JPG ou PNG · até 10 MB</p>
              <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => fileInput.current?.click()}>
                Escolher ficheiro
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="documento-emitido-em">Emitido em</Label>
                <Input id="documento-emitido-em" type="date" {...register('emitido_em')} />
                {errors.emitido_em && <p className="text-sm text-destructive">{errors.emitido_em.message}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="documento-valido-ate">Válido até</Label>
                <Input id="documento-valido-ate" type="date" {...register('valido_ate')} />
                {errors.valido_ate && <p className="text-sm text-destructive">{errors.valido_ate.message}</p>}
              </div>
            </div>
            {chosenType?.validade_meses && (
              <p className="text-xs text-muted-foreground">
                A validade é obrigatória para este tipo e não pode exceder {chosenType.validade_meses} meses após a emissão.
              </p>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} disabled={uploading}>Cancelar</Button>
              <Button type="submit" disabled={uploading || !selectedFile}>
                {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                {uploading ? 'A enviar…' : 'Submeter para revisão'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
