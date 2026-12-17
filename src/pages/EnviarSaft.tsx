import { useRef, useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { DocumentosAdicionais } from '@/components/saft/DocumentosAdicionais';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useEmpresa, useSaftUploads } from '@/hooks/useCredito';
import { parseSaft, validateSaft, type SaftParsed, type SaftValidation } from '@/lib/saft-parse';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { recordConsent, SAFT_ANALYSIS_VERSION } from '@/lib/legal/consent';
import {
  UploadCloud, FileX2, CheckCircle2, XCircle, Loader2, FileText, ShieldCheck,
} from 'lucide-react';

const kz = (v: number) =>
  new Intl.NumberFormat('pt-AO', { style: 'currency', currency: 'AOA', maximumFractionDigits: 0 }).format(v || 0);

const MAX_SAFT_FILE_SIZE = 25 * 1024 * 1024;

export default function EnviarSaft() {
  const { user } = useAuth();
  const empresaQuery = useEmpresa();
  const { data: empresa } = empresaQuery;
  const { data: uploads = [], isLoading: uploadsLoading, isError: uploadsError, refetch: refetchUploads } = useSaftUploads();
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);

  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [parsed, setParsed] = useState<SaftParsed | null>(null);
  const [validation, setValidation] = useState<SaftValidation | null>(null);
  const [analysisConsent, setAnalysisConsent] = useState(false);

  const handleFile = async (file: File) => {
    if (!analysisConsent) {
      toast.error('Autoriza a análise do SAF-T antes de escolher um ficheiro.');
      return;
    }
    if (!file.name.toLowerCase().endsWith('.xml') || file.size === 0 || file.size > MAX_SAFT_FILE_SIZE) {
      toast.error('Escolhe um ficheiro XML válido até 25 MB.');
      return;
    }
    setBusy(true);
    setParsed(null);
    setValidation(null);
    let uploadedPath: string | null = null;
    try {
      await recordConsent({ consent_type: 'saft_analysis', granted: true, document_version: SAFT_ANALYSIS_VERSION });
      const xml = await file.text();
      const p = parseSaft(xml);
      const v = validateSaft(p, empresa?.nif);
      setParsed(p);
      setValidation(v);

      const safeName = file.name.replace(/[^\w.-]/g, '_');
      const path = `${user!.id}/${crypto.randomUUID()}-${safeName}`;
      const { error: storageError } = await supabase.storage.from('saft').upload(path, file, {
        contentType: 'application/xml',
        upsert: false,
      });
      if (storageError) throw storageError;
      uploadedPath = path;

      const { error } = await supabase
        .from('saft_uploads')
        .insert({
          user_id: user!.id,
          empresa_id: empresa?.id ?? null,
          file_name: file.name,
          file_path: path,
          file_size: file.size,
          periodo_inicio: p.periodoInicio,
          periodo_fim: p.periodoFim,
          periodo_label: p.periodoLabel,
          nif_ficheiro: p.nif,
          hash_control: p.hashControl,
          software_cert_number: p.softwareCertNumber,
          total_vendas: p.totalVendas,
          num_documentos: p.numDocumentos,
          vendas_por_mes: p.vendasPorMes as unknown as never,
          produtos: p.produtos as unknown as never,
          estado: 'pendente_verificacao',
        });
      if (error) throw error;
      uploadedPath = null;

      if (v.valido) {
        toast.success('XML guardado em espaço privado. O resumo fica pendente de revisão administrativa antes de ser usado no score ou no crédito.');
      } else {
        toast.error('O ficheiro não passou a pré-validação local. Continua pendente e não será usado no score ou no crédito.');
      }

      qc.invalidateQueries({ queryKey: ['saft_uploads'] });
    } catch (e) {
      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage.from('saft').remove([uploadedPath]);
        if (cleanupError) console.error('Could not remove orphaned SAF-T upload', cleanupError);
      }
      toast.error(e instanceof Error ? e.message : 'Não foi possível ler o ficheiro.');
    } finally {
      setBusy(false);
    }
  };

  const checks = [
    { ok: validation?.formatoOk ?? false, label: 'Estrutura SAF-T (AO) reconhecida' },
    { ok: validation?.certificadoOk ?? false, label: 'Número de certificado AGT do software' },
    { ok: validation?.hashControlOk ?? false, label: 'HashControl e hashes presentes (presença, não assinatura verificada)' },
    { ok: validation?.nifOk ?? false, label: 'NIF corresponde à empresa registada' },
  ];

  return (
    <MainLayout
      title="Enviar SAF-T"
      description="Escolhe o ficheiro que o teu software de faturação já gera. A pré-validação é local e não substitui a verificação segura."
    >
      <div className="space-y-6">
        {empresaQuery.isError && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 p-4 text-sm">
            <p role="alert">Não foi possível carregar os dados da empresa para comparar o NIF do SAF-T.</p>
            <Button type="button" variant="outline" onClick={() => void empresaQuery.refetch()}>Tentar de novo</Button>
          </div>
        )}
        <section className="rounded-2xl border bg-card p-5" aria-labelledby="saft-validacoes">
          <h2 id="saft-validacoes" className="font-display text-lg font-semibold">O que verificamos</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            A pré-validação local verifica estes elementos. O resultado só fica confirmado após verificação segura.
          </p>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2" aria-live="polite">
            {checks.map(check => (
              <li key={check.label} className="flex items-start gap-2 rounded-xl bg-muted/40 p-3 text-sm">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary-ink" aria-hidden="true" />
                <span className="min-w-0 flex-1">{check.label}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {validation ? (check.ok ? 'Presente' : 'Verificar') : 'À espera do ficheiro'}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <Card>
          <CardContent className="p-0">
            <div className="flex items-start gap-3 border-b border-border p-5 sm:p-6" onClick={event => event.stopPropagation()}>
              <Checkbox
                id="saft-analysis-consent"
                checked={analysisConsent}
                onCheckedChange={checked => setAnalysisConsent(checked === true)}
                disabled={busy}
                aria-required="true"
                className="mt-0.5"
              />
              <Label htmlFor="saft-analysis-consent" className="cursor-pointer text-sm leading-relaxed text-muted-foreground">
                Autorizo a Aptus a ler este SAF-T (AO) no meu dispositivo para uma pré-validação e a guardar o XML original num espaço privado para revisão administrativa. O financiador escolhido só poderá consultar o XML e os campos extraídos se eu associar este ficheiro ao pedido e autorizar a partilha desse pedido. Os dados ficam pendentes e não são usados em score ou crédito até revisão.
              </Label>
            </div>
            <div
              onDragOver={e => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={e => {
                e.preventDefault(); setDrag(false);
                const f = e.dataTransfer.files?.[0];
                if (f && analysisConsent) handleFile(f);
              }}
              role="region"
              aria-label="Área para escolher ou largar um ficheiro SAF-T"
              className={`rounded-2xl border-2 border-dashed p-8 transition-colors sm:p-12 flex flex-col items-center text-center gap-3 ${
                !analysisConsent || busy ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
              } ${drag ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}`}
            >
              {busy ? <Loader2 className="w-10 h-10 animate-spin text-primary-ink" aria-hidden="true" />
                    : <UploadCloud className="w-10 h-10 text-primary-ink" aria-hidden="true" />}
              <p className="font-semibold text-lg">Arrasta o teu SAF-T (.xml) para aqui</p>
              <p className="text-sm text-muted-foreground max-w-md">
                Aceitamos o SAF-T (AO) mensal ou anual exportado por qualquer software certificado pela AGT.
                O XML é analisado no teu dispositivo e guardado num espaço privado para revisão.
              </p>
              <Button
                type="button"
                variant="secondary"
                disabled={busy || !analysisConsent}
                onClick={() => inputRef.current?.click()}
              >
                Escolher ficheiro SAF-T
              </Button>
              <input
                ref={inputRef}
                type="file"
                accept=".xml,text/xml,application/xml"
                className="hidden"
                disabled={!analysisConsent || busy}
                onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ''; }}
              />
            </div>
          </CardContent>
        </Card>

        {validation && parsed && (
          <Card className={`rounded-2xl ${validation.valido ? 'border-primary/40' : 'border-destructive/40'}`}>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-primary-ink" aria-hidden="true" /> Pré-validação local
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className={`text-sm font-semibold ${validation.valido ? 'text-primary-ink' : 'text-destructive'}`}>
                {validation.mensagem}
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {checks.map(c => (
                  <div key={c.label} className="flex items-center gap-2 text-sm">
                    {c.ok ? <CheckCircle2 className="w-4 h-4 text-primary-ink" aria-hidden="true" />
                          : <XCircle className="w-4 h-4 text-destructive" aria-hidden="true" />}
                    <span>{c.label}</span>
                  </div>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-4 pt-2 border-t">
                <div><p className="text-xs text-muted-foreground">Empresa</p><p className="font-semibold text-sm">{parsed.empresaNome || '—'}</p></div>
                <div><p className="text-xs text-muted-foreground">NIF</p><p className="font-semibold text-sm">{parsed.nif || '—'}</p></div>
                <div><p className="text-xs text-muted-foreground">Período</p><p className="font-semibold text-sm">{parsed.periodoLabel}</p></div>
                <div><p className="text-xs text-muted-foreground">Total facturado</p><p className="font-semibold text-sm">{kz(parsed.totalVendas)}</p></div>
              </div>
            </CardContent>
          </Card>
        )}

        <DocumentosAdicionais />

        <Card>
          <CardHeader><CardTitle className="font-display text-base">Histórico de envios</CardTitle></CardHeader>
          <CardContent>
            {uploadsError ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 p-4 text-sm">
                <p role="alert">Não foi possível carregar o histórico de SAF-T.</p>
                <Button type="button" variant="outline" onClick={() => void refetchUploads()}>Tentar de novo</Button>
              </div>
            ) : uploadsLoading ? (
              <div className="space-y-2" role="status" aria-busy="true">
                {[1, 2].map(item => <div key={item} className="h-14 animate-pulse rounded-lg bg-muted" />)}
                <span className="sr-only">A carregar o histórico de SAF-T</span>
              </div>
            ) : uploads.length === 0 ? (
              <p className="text-sm text-muted-foreground flex items-center gap-2">
                <FileX2 className="w-4 h-4" /> Ainda não enviaste nenhum ficheiro.
              </p>
            ) : (
              <div className="space-y-2">
                {uploads.map(u => (
                  <div key={u.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-muted/40 p-3">
                    <FileText className="w-4 h-4 text-primary-ink shrink-0" aria-hidden="true" />
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm truncate">{u.file_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {u.periodo_label} · {u.num_documentos} documentos · {kz(Number(u.total_vendas))}
                      </p>
                    </div>
                    <Badge
                      variant={u.estado === 'validado' ? 'default' : u.estado === 'rejeitado' ? 'destructive' : 'secondary'}
                      className="capitalize"
                    >
                      {u.estado === 'pendente_verificacao' ? 'Em validação' : u.estado === 'validado' ? 'Validado' : u.estado}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
