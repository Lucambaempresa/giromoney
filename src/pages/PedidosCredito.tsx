import { useMemo, useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useEmpresa, usePedidosCredito, useSaftUploads, useBancos, useDocumentosAdicionais } from '@/hooks/useCredito';
import { calcularScore } from '@/lib/credit-score';
import type { SaftMonth } from '@/lib/saft-parse';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Banknote, Landmark, Send, Loader2, Inbox, FileText, Eye, Package, ReceiptText, MessageCircle } from 'lucide-react';
import { recordConsent } from '@/lib/legal/consent';
import { useRequisitosBanco, type RequisitoDocumentoCredito } from '@/hooks/useBanco';
import { CaminhoCompra } from '@/components/giro/ciclo';
import type { CaminhoCompraValor } from '@/components/giro/ciclo';
import { ConversaPedido } from '@/components/credito/ConversaPedido';

const BANK_SHARE_VERSION = '2026-10-29-v1';

const kz = (v: number) =>
  new Intl.NumberFormat('pt-AO', { style: 'currency', currency: 'AOA', maximumFractionDigits: 0 }).format(v || 0);

export default function PedidosCredito() {
  const { user } = useAuth();
  const empresaQuery = useEmpresa();
  const { data: empresa } = empresaQuery;
  const uploadsQuery = useSaftUploads();
  const { data: uploads = [] } = uploadsQuery;
  const pedidosQuery = usePedidosCredito();
  const { data: pedidos = [] } = pedidosQuery;
  const bancosQuery = useBancos();
  const { data: bancos = [] } = bancosQuery;
  const documentosQuery = useDocumentosAdicionais();
  const { data: documentos = [] } = documentosQuery;
  const qc = useQueryClient();

  const [valor, setValor] = useState('');
  const [finalidade, setFinalidade] = useState('');
  const [banco, setBanco] = useState<string>('');
  const [shareConsent, setShareConsent] = useState(false);
  const [documentosSeleccionados, setDocumentosSeleccionados] = useState<string[]>([]);
  const [saftSeleccionados, setSaftSeleccionados] = useState<string[]>([]);
  const [caminhoCompra, setCaminhoCompra] = useState<CaminhoCompraValor>('outro_fornecedor');
  const [beneficiario, setBeneficiario] = useState('');
  const [nifBeneficiario, setNifBeneficiario] = useState('');
  const [referenciaDocumento, setReferenciaDocumento] = useState('');
  const [produtosPretendidos, setProdutosPretendidos] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewRequirement, setPreviewRequirement] = useState<RequisitoDocumentoCredito | null>(null);
  const [conversaAbertaPedido, setConversaAbertaPedido] = useState<string | null>(null);
  const requisitosQuery = useRequisitosBanco(banco || undefined);
  const { data: requisitos = [] } = requisitosQuery;
  const pedidoIdsPartilhados = useMemo(
    () => pedidos.filter(pedido => pedido.banco_id).map(pedido => pedido.id),
    [pedidos],
  );
  const consentimentosQuery = useQuery({
    queryKey: ['consentimento_partilha_pedidos', pedidoIdsPartilhados],
    enabled: !!user && pedidoIdsPartilhados.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('consent_events')
        .select('id,request_id,bank_id,granted,created_at')
        .eq('user_id', user!.id)
        .eq('consent_type', 'bank_share')
        .in('request_id', pedidoIdsPartilhados)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const consentimentoPorPedido = useMemo(() => {
    const estados = new Map<string, { bankId: string | null; granted: boolean }>();
    for (const evento of consentimentosQuery.data ?? []) {
      if (evento.request_id && !estados.has(evento.request_id)) {
        estados.set(evento.request_id, { bankId: evento.bank_id, granted: evento.granted });
      }
    }
    return estados;
  }, [consentimentosQuery.data]);

  const meses = useMemo<SaftMonth[]>(() => {
    const map = new Map<string, SaftMonth>();
    for (const u of uploads.filter(upload => upload.estado === 'validado')) {
      for (const m of u.vendas_por_mes ?? []) {
        const cur = map.get(m.mes) ?? { mes: m.mes, total: 0, documentos: 0 };
        cur.total += m.total; cur.documentos += m.documentos;
        map.set(m.mes, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.mes.localeCompare(b.mes));
  }, [uploads]);

  const score = useMemo(() => calcularScore(meses), [meses]);
  const pronto = meses.length > 0 && !!empresa;

  const submeter = async () => {
    const v = Number(valor.replace(/\s/g, '').replace(',', '.'));
    if (!v || v <= 0) { toast.error('Indica o valor que pretendes.'); return; }
    if (banco && !shareConsent) { toast.error('Autoriza a partilha com o banco escolhido antes de submeter.'); return; }
    setSaving(true);
    const { data: pedido, error } = await supabase.from('pedidos_credito').insert({
      user_id: user!.id,
      empresa_id: empresa?.id ?? null,
      banco_id: banco || null,
      valor_solicitado: v,
      valor_sugerido: null,
      finalidade: finalidade || null,
      score_no_pedido: null,
      estado: 'submetido',
      dossier: {
        caminho_compra: caminhoCompra,
        beneficiario: caminhoCompra === 'tomador' ? null : beneficiario.trim() || null,
        nif_beneficiario: caminhoCompra === 'tomador' ? null : nifBeneficiario.trim() || null,
        referencia_documento: caminhoCompra === 'tomador' ? null : referenciaDocumento.trim() || null,
        produtos_pretendidos: caminhoCompra === 'tomador' ? produtosPretendidos.trim() || null : null,
      },
    }).select('id').single();
    if (error) {
      setSaving(false);
      toast.error(error.message);
      return;
    }
    if (documentosSeleccionados.length > 0) {
      const { error: documentosError } = await supabase
        .from('documentos_adicionais')
        .update({ pedido_id: pedido.id })
        .in('id', documentosSeleccionados);
      if (documentosError) {
        setSaving(false);
        toast.error(`O pedido foi criado, mas os documentos não ficaram associados: ${documentosError.message}`);
        qc.invalidateQueries({ queryKey: ['pedidos_credito'] });
        return;
      }
      qc.invalidateQueries({ queryKey: ['documentos_adicionais'] });
    }
    if (saftSeleccionados.length > 0) {
      const { error: saftError } = await supabase
        .from('saft_uploads')
        .update({ pedido_id: pedido.id })
        .in('id', saftSeleccionados);
      if (saftError) {
        setSaving(false);
        toast.error(`O pedido foi criado, mas os SAF-T não ficaram associados: ${saftError.message}`);
        qc.invalidateQueries({ queryKey: ['pedidos_credito'] });
        return;
      }
      qc.invalidateQueries({ queryKey: ['saft_uploads'] });
    }
    if (banco) {
      try {
        await recordConsent({
          consent_type: 'bank_share',
          granted: true,
          document_version: BANK_SHARE_VERSION,
          bank_id: banco,
          request_id: pedido.id,
        });
      } catch {
        setSaving(false);
        toast.error('O pedido foi criado, mas não foi partilhado. Tenta novamente ou contacta a Aptus.');
        qc.invalidateQueries({ queryKey: ['pedidos_credito'] });
        return;
      }
    }
    setSaving(false);
    setValor(''); setFinalidade(''); setBanco('');
    setDocumentosSeleccionados([]);
    setSaftSeleccionados([]);
    setShareConsent(false);
    qc.invalidateQueries({ queryKey: ['pedidos_credito'] });
    toast.success(banco ? 'Pedido submetido e partilhado com o banco escolhido.' : 'Pedido submetido sem partilha com um banco.');
  };

  const revogarPartilha = async (pedidoId: string, bancoId: string) => {
    let consentRevoked = false;
    try {
      await recordConsent({
        consent_type: 'bank_share',
        granted: false,
        document_version: BANK_SHARE_VERSION,
        bank_id: bancoId,
        request_id: pedidoId,
      });
      consentRevoked = true;
      qc.invalidateQueries({ queryKey: ['consentimento_partilha_pedidos'] });
      setConversaAbertaPedido(current => current === pedidoId ? null : current);
      const { error: documentosError } = await supabase
        .from('documentos_adicionais')
        .update({ pedido_id: null })
        .eq('pedido_id', pedidoId);
      if (documentosError) throw documentosError;
      const { error: saftError } = await supabase
        .from('saft_uploads')
        .update({ pedido_id: null })
        .eq('pedido_id', pedidoId);
      if (saftError) throw saftError;
      qc.invalidateQueries({ queryKey: ['pedidos_credito'] });
      qc.invalidateQueries({ queryKey: ['documentos_adicionais'] });
      qc.invalidateQueries({ queryKey: ['saft_uploads'] });
      toast.success('Consentimento retirado. O banco deixa de ver este pedido.');
    } catch {
      toast.error(consentRevoked
        ? 'O consentimento foi retirado, mas não foi possível terminar a desvinculação dos documentos. O banco já perdeu o acesso.'
        : 'Não foi possível retirar o consentimento. Tenta novamente.');
    }
  };

  return (
    <MainLayout
      title="Pedir crédito"
      description="Prepara o pedido com base nos teus dados e escolhe a quem autorizas a partilha do dossier."
    >
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        {empresaQuery.isError && (
          <div className="lg:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 p-4 text-sm">
            <p role="alert">Não foi possível carregar os dados da empresa. Tenta novamente antes de submeter o pedido.</p>
            <Button type="button" size="sm" variant="outline" onClick={() => void empresaQuery.refetch()}>Tentar de novo</Button>
          </div>
        )}
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Banknote className="w-4 h-4 text-primary-ink" /> Novo pedido
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {!pronto && (
              <p className="text-sm text-muted-foreground">
                Regista a tua empresa e envia pelo menos um SAF-T válido para poderes pedir crédito.
              </p>
            )}
            <div className="rounded-xl border bg-muted/30 p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Estimativa local não enviada ao banco</p>
                <p className="text-2xl font-semibold tabular-nums">{kz(score.limiteRecomendado)}</p>
              </div>
              <Badge>Score {score.score} · Classe {score.classe}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Estimativa, não decisão de crédito. Não enviamos scores nem dados SAF-T ainda não verificados ao banco.
            </p>

            <div className="space-y-2">
              <Label>Valor pretendido (AOA)</Label>
              <Input inputMode="decimal" placeholder="Ex.: 5000000" value={valor}
                     onChange={e => setValor(e.target.value)} disabled={!pronto} />
            </div>

            <div className="space-y-2">
              <Label>Banco parceiro (opcional)</Label>
              <Select value={banco} onValueChange={setBanco} disabled={!pronto || bancos.length === 0 || bancosQuery.isLoading || bancosQuery.isError}>
                <SelectTrigger><SelectValue placeholder={
                  bancosQuery.isLoading ? 'A carregar instituições'
                    : bancosQuery.isError ? 'Não foi possível carregar'
                      : bancos.length ? 'Escolher banco' : 'Sem bancos disponíveis'
                } /></SelectTrigger>
                <SelectContent>
                  {bancos.map((b: { id: string; nome: string }) => (
                    <SelectItem key={b.id} value={b.id}>{b.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {bancosQuery.isError && (
                <div className="flex items-center justify-between gap-3 text-xs text-destructive">
                  <p role="alert">Não foi possível carregar as instituições financeiras.</p>
                  <Button type="button" size="sm" variant="outline" onClick={() => void bancosQuery.refetch()}>Tentar de novo</Button>
                </div>
              )}
            </div>

            {banco && (
              <div className="space-y-3 rounded-2xl border border-border p-4">
                <div>
                  <p className="font-semibold text-sm flex items-center gap-2">
                    <FileText className="w-4 h-4 text-primary-ink" /> Documentos pedidos pelo banco
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Consulta os requisitos e os modelos antes de autorizar a partilha do pedido.
                  </p>
                </div>
                {requisitosQuery.isLoading ? (
                  <div className="space-y-2" role="status" aria-busy="true">
                    {[1, 2].map(item => <div key={item} className="h-12 animate-pulse rounded-lg bg-muted" />)}
                    <span className="sr-only">A carregar os requisitos documentais</span>
                  </div>
                ) : requisitosQuery.isError ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 p-3 text-sm">
                    <p role="alert">Não foi possível carregar os requisitos documentais do banco.</p>
                    <Button type="button" size="sm" variant="outline" onClick={() => void requisitosQuery.refetch()}>
                      Tentar de novo
                    </Button>
                  </div>
                ) : requisitos.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Este banco ainda não publicou documentos necessários.</p>
                ) : (
                  <ul className="space-y-2">
                    {requisitos.map(requisito => (
                      <li key={requisito.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/40 p-3">
                        <div className="flex-1 min-w-[160px]">
                          <p className="text-sm font-medium">{requisito.title}</p>
                          {requisito.description && (
                            <p className="text-xs text-muted-foreground mt-0.5">{requisito.description}</p>
                          )}
                        </div>
                        <Badge variant={requisito.required ? 'default' : 'secondary'}>
                          {requisito.required ? 'Obrigatório' : 'Opcional'}
                        </Badge>
                        {requisito.template_content && (
                          <Button type="button" size="sm" variant="outline"
                            onClick={() => setPreviewRequirement(requisito)}>
                            <Eye className="w-4 h-4" aria-hidden="true" /> Ver modelo
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {banco && (
              <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/40 p-3">
                <Checkbox
                  id="bank-share-consent"
                  checked={shareConsent}
                  onCheckedChange={checked => setShareConsent(checked === true)}
                  disabled={!pronto || saving}
                  aria-required="true"
                  className="mt-0.5"
                />
                <Label htmlFor="bank-share-consent" className="cursor-pointer text-sm leading-relaxed text-muted-foreground">
                  Autorizo a Aptus a partilhar o Dossier deste pedido com o banco escolhido. Posso retirar esta autorização mais tarde; a retirada bloqueia o acesso futuro do banco através da Aptus.
                </Label>
              </div>
            )}

            <section className="space-y-2 rounded-xl border border-border p-4" aria-labelledby="documentos-pedido-titulo">
              <div>
                <h2 id="documentos-pedido-titulo" className="text-sm font-semibold">Documentos deste pedido</h2>
                <p className="text-xs text-muted-foreground">Só os documentos seleccionados ficam associados a este pedido. O banco escolhido só os vê com a tua autorização.</p>
                {!banco && <p className="text-xs text-warning-foreground">Escolhe um banco para anexar documentos a este pedido.</p>}
              </div>
              {documentosQuery.isLoading ? (
                <div className="space-y-2" role="status" aria-busy="true">
                  {[1, 2].map(item => <div key={item} className="h-10 animate-pulse rounded-lg bg-muted" />)}
                  <span className="sr-only">A carregar documentos disponíveis</span>
                </div>
              ) : documentosQuery.isError ? (
                <p role="alert" className="text-sm text-destructive">Não foi possível carregar os documentos disponíveis para anexar.</p>
              ) : documentos.filter(documento => !documento.pedido_id).length === 0 ? (
                <p className="text-sm text-muted-foreground">Não tens documentos disponíveis para anexar. Carrega-os na área Documentos.</p>
              ) : documentos.filter(documento => !documento.pedido_id).map(documento => (
                <label key={documento.id} className="flex items-center gap-3 rounded-lg bg-muted/40 p-3 text-sm">
                  <Checkbox
                    checked={documentosSeleccionados.includes(documento.id)}
                    disabled={saving || !banco}
                    onCheckedChange={checked => setDocumentosSeleccionados(actual => checked
                      ? [...actual, documento.id]
                      : actual.filter(id => id !== documento.id))}
                  />
                  <span className="min-w-0 flex-1 truncate">{documento.file_name}</span>
                  <Badge variant="secondary">{documento.tipo.replace(/_/g, ' ')}</Badge>
                </label>
              ))}
            </section>

            <section className="space-y-2 rounded-xl border border-border p-4" aria-labelledby="saft-pedido-titulo">
              <div>
                <h2 id="saft-pedido-titulo" className="text-sm font-semibold">SAF-T deste pedido</h2>
                <p className="text-xs text-muted-foreground">Só SAF-T revistos pela administração podem ser consultados pelo financiador com consentimento activo.</p>
                {!banco && <p className="text-xs text-warning-foreground">Escolhe um banco para anexar SAF-T a este pedido.</p>}
              </div>
              {uploadsQuery.isLoading ? (
                <div className="space-y-2" role="status" aria-busy="true">
                  {[1, 2].map(item => <div key={item} className="h-10 animate-pulse rounded-lg bg-muted" />)}
                  <span className="sr-only">A carregar ficheiros SAF-T disponíveis</span>
                </div>
              ) : uploadsQuery.isError ? (
                <p role="alert" className="text-sm text-destructive">Não foi possível carregar os ficheiros SAF-T disponíveis.</p>
              ) : uploads.filter(upload => !upload.pedido_id && upload.file_path).length === 0 ? (
                <p className="text-sm text-muted-foreground">Não tens SAF-T disponível para anexar.</p>
              ) : uploads.filter(upload => !upload.pedido_id && upload.file_path).map(upload => (
                <label key={upload.id} className="flex items-center gap-3 rounded-lg bg-muted/40 p-3 text-sm">
                  <Checkbox
                    checked={saftSeleccionados.includes(upload.id)}
                    disabled={saving || !banco}
                    onCheckedChange={checked => setSaftSeleccionados(actual => checked
                      ? [...actual, upload.id]
                      : actual.filter(id => id !== upload.id))}
                  />
                  <span className="min-w-0 flex-1 truncate">{upload.file_name}</span>
                  <Badge variant={upload.estado === 'validado' ? 'default' : 'secondary'}>{upload.estado === 'validado' ? 'Revisto' : 'Pendente'}</Badge>
                </label>
              ))}
            </section>

            <div className="space-y-2">
              <Label>Finalidade</Label>
              <Textarea rows={3} placeholder="Compra de stock, pagamento a fornecedores, expansão..."
                        value={finalidade} onChange={e => setFinalidade(e.target.value)} disabled={!pronto} />
            </div>

            <Button className="w-full" onClick={submeter} disabled={!pronto || saving || (!!banco && !shareConsent)}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}
              {saving ? 'A enviar pedido' : 'Enviar pedido'}
            </Button>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="font-display text-base">Caminho de compra</CardTitle>
              <p className="text-xs text-muted-foreground">Escolhe como o valor aprovado pode ser usado.</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <CaminhoCompra value={caminhoCompra} onChange={setCaminhoCompra} />

              {caminhoCompra !== 'tomador' ? (
                <section className="space-y-3 rounded-2xl border border-primary/20 bg-primary/5 p-4" aria-labelledby="pagamento-fornecedor-titulo">
                  <div className="flex items-start gap-3">
                    <ReceiptText className="mt-0.5 h-4 w-4 shrink-0 text-primary-ink" aria-hidden="true" />
                    <div>
                      <h3 id="pagamento-fornecedor-titulo" className="text-sm font-semibold">
                        Pagar a fatura ou proforma de outra empresa
                      </h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Indica a empresa beneficiária e a referência do documento. Estes dados ajudam a preparar o pedido; o financiador mantém a decisão.
                      </p>
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="beneficiario">Empresa beneficiária</Label>
                      <Input id="beneficiario" value={beneficiario} onChange={evento => setBeneficiario(evento.target.value)} placeholder="Nome da empresa" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="nif-beneficiario">NIF do beneficiário</Label>
                      <Input id="nif-beneficiario" value={nifBeneficiario} onChange={evento => setNifBeneficiario(evento.target.value)} placeholder="NIF" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="referencia-documento">Referência da fatura ou proforma</Label>
                    <Input id="referencia-documento" value={referenciaDocumento} onChange={evento => setReferenciaDocumento(evento.target.value)} placeholder="Ex.: PRO-2026-0042" />
                  </div>
                </section>
              ) : (
                <section className="space-y-3 rounded-2xl border border-primary/20 bg-primary/5 p-4" aria-labelledby="receber-produtos-titulo">
                  <div className="flex items-start gap-3">
                    <Package className="mt-0.5 h-4 w-4 shrink-0 text-primary-ink" aria-hidden="true" />
                    <div>
                      <h3 id="receber-produtos-titulo" className="text-sm font-semibold">Receber financiamento em produtos</h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Só é possível se o financiador autorizar. Lista os produtos ou serviços necessários e anexa a proforma.
                      </p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="produtos-pretendidos">Produtos ou serviços pretendidos</Label>
                    <Textarea
                      id="produtos-pretendidos"
                      rows={3}
                      value={produtosPretendidos}
                      onChange={evento => setProdutosPretendidos(evento.target.value)}
                      placeholder="Ex.: 100 unidades de matéria-prima, equipamento ou serviço..."
                    />
                  </div>
                </section>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Landmark className="w-4 h-4 text-primary-ink" /> Pré-visualização local
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {[
                ['Empresa', empresa?.nome ?? '—'],
                ['NIF', empresa?.nif ?? '—'],
                ['Facturação média mensal', kz(score.mediaMensal)],
                ['Meses de histórico', String(score.mesesAnalisados)],
                ['Volatilidade', `${(score.volatilidade * 100).toFixed(0)}%`],
                ['Crescimento', `${score.crescimentoPct > 0 ? '+' : ''}${score.crescimentoPct}%`],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between border-b last:border-0 py-1.5">
                  <span className="text-muted-foreground">{k}</span>
                  <span className="font-semibold">{v}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader><CardTitle className="text-base">Os meus pedidos</CardTitle></CardHeader>
            <CardContent>
              {pedidosQuery.isError && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 p-3 text-sm">
                  <p role="alert">Não foi possível carregar os teus pedidos de crédito.</p>
                  <Button type="button" size="sm" variant="outline" onClick={() => void pedidosQuery.refetch()}>
                    Tentar de novo
                  </Button>
                </div>
              )}
              {consentimentosQuery.isError && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 p-3 text-sm">
                  <p role="alert">Não foi possível confirmar os consentimentos de partilha.</p>
                  <Button type="button" size="sm" variant="outline" onClick={() => void consentimentosQuery.refetch()}>
                    Tentar de novo
                  </Button>
                </div>
              )}
              {pedidosQuery.isError ? null : pedidosQuery.isLoading ? (
                <div className="space-y-2" role="status" aria-busy="true">
                  {[1, 2].map(item => <div key={item} className="h-14 animate-pulse rounded-lg bg-muted" />)}
                  <span className="sr-only">A carregar os teus pedidos</span>
                </div>
              ) : pedidos.length === 0 ? (
                <p className="text-sm text-muted-foreground flex items-center gap-2">
                  <Inbox className="w-4 h-4" /> Sem pedidos submetidos.
                </p>
              ) : (
                <div className="divide-y">
                  {pedidos.map(p => {
                    const consentimento = consentimentoPorPedido.get(p.id);
                    const partilhaActiva = consentimento?.granted && consentimento.bankId === p.banco_id;
                    return (
                    <div key={p.id} className="space-y-3 border-b py-3 last:border-0">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold">{kz(p.valor_solicitado)}</p>
                          <p className="text-xs text-muted-foreground truncate">
                            {new Date(p.created_at).toLocaleDateString('pt-AO')} · {p.finalidade || 'Finalidade não indicada'}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="secondary" className="capitalize shrink-0">{p.estado}</Badge>
                          {p.banco_id && (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!partilhaActiva || consentimentosQuery.isLoading || consentimentosQuery.isError}
                                onClick={() => setConversaAbertaPedido(current => current === p.id ? null : p.id)}
                              >
                                <MessageCircle className="mr-2 h-4 w-4" />
                                {conversaAbertaPedido === p.id ? 'Fechar conversa' : 'Conversa institucional'}
                              </Button>
                              <Button type="button" variant="ghost" size="sm" className="text-xs" onClick={() => revogarPartilha(p.id, p.banco_id!)}>
                                Retirar consentimento de partilha
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                      {p.banco_id && !consentimentosQuery.isLoading && !consentimentosQuery.isError && !partilhaActiva && (
                        <p className="text-xs text-muted-foreground">A conversa e os documentos só ficam disponíveis enquanto a partilha deste pedido estiver autorizada.</p>
                      )}
                      {conversaAbertaPedido === p.id && partilhaActiva && (
                        <div className="rounded-xl border p-4">
                          <ConversaPedido pedidoId={p.id} />
                        </div>
                      )}
                    </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

        </div>
      </div>
      <Dialog open={!!previewRequirement} onOpenChange={open => { if (!open) setPreviewRequirement(null); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Pré-visualização: {previewRequirement?.title}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{previewRequirement?.description}</p>
          <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-xl border bg-muted/30 p-4 text-sm font-sans">
            {previewRequirement?.template_content}
          </pre>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}
