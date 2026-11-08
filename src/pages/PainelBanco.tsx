import { useMemo, useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useBancos } from '@/hooks/useCredito';
import {
  useMeuBanco, usePedidosBanco, useDecidirPedido, useDesembolsosBanco,
  useActualizarDesembolso, useGiroEventos, useRequisitosBanco, type PedidoBanco,
  type RequisitoDocumentoCredito,
} from '@/hooks/useBanco';
import { formatCurrency } from '@/lib/format';
import { calcularScore } from '@/lib/credit-score';
import type { SaftMonth } from '@/lib/saft-parse';
import { PoliticaFinanciador } from '@/components/giro/dossier';
import {
  Landmark, Gauge, TrendingUp, CheckCircle2, XCircle, HelpCircle,
  Banknote, Activity, CalendarClock, Loader2, FileText, Plus, Trash2, Eye,
  Download,
} from 'lucide-react';
import { toast } from 'sonner';

const estadoBadge: Record<string, string> = {
  pendente: 'bg-muted text-muted-foreground',
  aprovado: 'bg-primary/15 text-primary',
  rejeitado: 'bg-destructive/15 text-destructive',
  mais_info: 'bg-secondary text-secondary-foreground',
  em_curso: 'bg-primary/15 text-primary',
  pago: 'bg-primary/15 text-primary',
  incumprido: 'bg-destructive/15 text-destructive',
};

function melhorMomento(dossier: Record<string, unknown> | null): string {
  const meses = (dossier?.vendas_por_mes as { mes: string; total: number }[] | undefined) ?? [];
  if (!meses.length) return 'Sem histórico de sazonalidade suficiente para recomendar um momento.';
  const pico = meses.reduce((a, b) => (b.total > a.total ? b : a));
  const vale = meses.reduce((a, b) => (b.total < a.total ? b : a));
  return `O pico de vendas observado foi em ${pico.mes} e o mínimo em ${vale.mes}. Usa este histórico como contexto na tua análise; é uma estimativa, não uma recomendação de desembolso.`;
}

export default function PainelBanco() {
  const { role, workspaceRole } = useAuth();
  const { data: bancoProprio, isLoading: loadingBanco } = useMeuBanco();
  const { data: bancos = [] } = useBancos();
  const [bancoSeleccionadoAdmin, setBancoSeleccionadoAdmin] = useState('');
  const isAdminBankPreview = role === 'admin' && workspaceRole === 'banco';
  const banco = isAdminBankPreview
    ? bancos.find(item => item.id === bancoSeleccionadoAdmin) ?? null
    : bancoProprio;
  const { data: pedidos = [], isLoading } = usePedidosBanco(banco?.id);
  const { data: desembolsos = [] } = useDesembolsosBanco(banco?.id);
  const { data: eventos = [] } = useGiroEventos(banco?.id);
  const { data: requisitos = [] } = useRequisitosBanco(banco?.id, true);
  const decidir = useDecidirPedido();
  const actualizar = useActualizarDesembolso();
  const queryClient = useQueryClient();
  const { data: documentosPedido = [], isLoading: loadingDocumentos } = useQuery({
    queryKey: ['documentos_pedido_banco', seleccionado?.id],
    enabled: !!banco && !!seleccionado,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('documentos_adicionais')
        .select('id,tipo,file_name,file_path,created_at')
        .eq('pedido_id', seleccionado!.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as { id: string; tipo: string; file_name: string; file_path: string; created_at: string }[];
    },
  });
  const { data: saftPedido = [], isLoading: loadingSaft } = useQuery({
    queryKey: ['saft_pedido_banco', seleccionado?.id],
    enabled: !!banco && !!seleccionado,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('saft_uploads')
        .select('id,file_name,file_path,periodo_label,total_vendas,num_documentos,vendas_por_mes,created_at')
        .eq('pedido_id', seleccionado!.id)
        .eq('estado', 'validado')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as {
        id: string; file_name: string; file_path: string; periodo_label: string | null;
        total_vendas: number; num_documentos: number; vendas_por_mes: SaftMonth[] | null; created_at: string;
      }[];
    },
  });

  const [seleccionado, setSeleccionado] = useState<PedidoBanco | null>(null);
  const [obs, setObs] = useState('');
  const [valor, setValor] = useState('');
  const [requisitoTitle, setRequisitoTitle] = useState('');
  const [requisitoDescription, setRequisitoDescription] = useState('');
  const [requisitoTemplate, setRequisitoTemplate] = useState('');
  const [requisitoRequired, setRequisitoRequired] = useState(true);
  const [previewRequirement, setPreviewRequirement] = useState<RequisitoDocumentoCredito | null>(null);
  const [savingRequirement, setSavingRequirement] = useState(false);

  if (loadingBanco) {
    return <MainLayout><div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div></MainLayout>;
  }

  if (!isAdminBankPreview && bancoProprio && !bancoProprio.ativo) {
    return (
      <MainLayout>
        <div className="mx-auto max-w-lg space-y-3 py-20 text-center">
          <Landmark className="mx-auto h-10 w-10 text-primary" />
          <h1 className="font-display text-2xl font-bold">Conta de financiador em validação</h1>
          <p className="text-muted-foreground">A administração está a confirmar a associação institucional e a licença do BNA. O painel fica disponível depois da activação.</p>
        </div>
      </MainLayout>
    );
  }

  if (!banco) {
    return (
      <MainLayout>
        <div className="max-w-lg mx-auto text-center py-20 space-y-3">
          <Landmark className="w-10 h-10 text-primary mx-auto" />
          <h1 className="font-display text-2xl font-bold">Painel do Financiador</h1>
          {isAdminBankPreview ? (
            <div className="space-y-3">
              <p className="text-muted-foreground">Escolhe a instituição que queres pré-visualizar como administrador.</p>
              <Select value={bancoSeleccionadoAdmin} onValueChange={setBancoSeleccionadoAdmin}>
                <SelectTrigger><SelectValue placeholder="Seleccionar instituição financeira" /></SelectTrigger>
                <SelectContent>
                  {bancos.map(item => <SelectItem key={item.id} value={item.id}>{item.nome}</SelectItem>)}
                </SelectContent>
              </Select>
              {bancos.length === 0 && <p className="text-sm text-muted-foreground">Não existem instituições activas para pré-visualizar.</p>}
            </div>
          ) : (
            <p className="text-muted-foreground">
              Esta área é exclusiva para instituições financeiras registadas no Giro. A tua conta
              ainda não está associada a nenhuma instituição parceira.
            </p>
          )}
        </div>
      </MainLayout>
    );
  }

  const totalConcedido = desembolsos.reduce((s, d) => s + Number(d.valor || 0), 0);
  const mesesDoDossier = useMemo(() => {
    const meses = new Map<string, SaftMonth>();
    saftPedido.forEach(upload => (upload.vendas_por_mes ?? []).forEach(mes => {
      const actual = meses.get(mes.mes) ?? { mes: mes.mes, total: 0, documentos: 0 };
      actual.total += mes.total;
      actual.documentos += mes.documentos;
      meses.set(mes.mes, actual);
    }));
    return Array.from(meses.values()).sort((a, b) => a.mes.localeCompare(b.mes));
  }, [saftPedido]);
  const scoreDoDossier = useMemo(() => mesesDoDossier.length ? calcularScore(mesesDoDossier) : null, [mesesDoDossier]);

  const agir = (decisao: 'aprovado' | 'rejeitado' | 'mais_info') => {
    if (!seleccionado) return;
    decidir.mutate({
      pedido: seleccionado,
      decisao,
      observacoes: obs,
      valorAprovado: decisao === 'aprovado'
        ? Number(valor || seleccionado.valor_solicitado)
        : undefined,
    }, { onSuccess: () => { setSeleccionado(null); setObs(''); setValor(''); } });
  };

  const abrirDocumentoPedido = async (filePath: string, fileName: string) => {
    const { data, error } = await supabase.storage
      .from('documentos-adicionais')
      .createSignedUrl(filePath, 300, { download: fileName });
    if (error || !data) {
      toast.error('Não foi possível abrir o documento deste pedido.');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  const abrirSaftPedido = async (filePath: string, fileName: string) => {
    const { data, error } = await supabase.storage.from('saft').createSignedUrl(filePath, 300, { download: fileName });
    if (error || !data) {
      toast.error('Não foi possível abrir o SAF-T deste pedido.');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  const guardarRequisito = async () => {
    if (!banco || !requisitoTitle.trim()) {
      toast.error('Indica o nome do documento necessário.');
      return;
    }
    setSavingRequirement(true);
    const { error } = await supabase.from('bank_credit_requirements').insert({
      bank_id: banco.id,
      title: requisitoTitle.trim(),
      description: requisitoDescription.trim(),
      required: requisitoRequired,
      template_content: requisitoTemplate.trim(),
      sort_order: requisitos.length,
    });
    setSavingRequirement(false);
    if (error) {
      toast.error('Não foi possível guardar o requisito.');
      console.error('Could not save bank credit requirement', error);
      return;
    }
    setRequisitoTitle('');
    setRequisitoDescription('');
    setRequisitoTemplate('');
    setRequisitoRequired(true);
    queryClient.invalidateQueries({ queryKey: ['requisitos_credito_banco', banco.id] });
    toast.success('Documento necessário adicionado.');
  };

  const removerRequisito = async (id: string) => {
    const { error } = await supabase.from('bank_credit_requirements').delete().eq('id', id);
    if (error) {
      toast.error('Não foi possível remover o requisito.');
      console.error('Could not remove bank credit requirement', error);
      return;
    }
    queryClient.invalidateQueries({ queryKey: ['requisitos_credito_banco', banco.id] });
    toast.success('Requisito removido.');
  };

  return (
    <MainLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight flex items-center gap-2">
            <Landmark className="w-6 h-6 text-primary" aria-hidden="true" /> {banco.nome}
          </h1>
          <p className="text-muted-foreground text-sm">
            A decisão e o desembolso cabem ao financiador. O Giro regista as informações introduzidas na plataforma.
          </p>
          {isAdminBankPreview && bancos.length > 1 && (
            <Select value={banco.id} onValueChange={setBancoSeleccionadoAdmin}>
              <SelectTrigger className="mt-3 max-w-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                {bancos.map(item => <SelectItem key={item.id} value={item.id}>{item.nome}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { icon: Activity, label: 'Pedidos recebidos', valor: String(pedidos.length) },
            { icon: Banknote, label: 'Desembolsos registados', valor: formatCurrency(totalConcedido) },
            { icon: CalendarClock, label: 'Em curso', valor: String(desembolsos.filter(d => d.estado === 'em_curso' || d.estado === 'pendente').length) },
          ].map(({ icon: I, label, valor: v }) => (
            <div key={label} className="rounded-2xl border border-border bg-card p-5">
              <I className="w-4 h-4 text-primary mb-2" aria-hidden="true" />
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="text-xl font-black">{v}</p>
            </div>
          ))}
        </div>

        <Tabs defaultValue="pedidos">
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1 sm:w-auto">
            <TabsTrigger value="pedidos">Pedidos recebidos</TabsTrigger>
            <TabsTrigger value="politica">Política</TabsTrigger>
            <TabsTrigger value="documentos">Documentos necessários</TabsTrigger>
            <TabsTrigger value="creditos">Desembolsos registados</TabsTrigger>
            <TabsTrigger value="eventos">Eventos do Giro</TabsTrigger>
            <TabsTrigger value="relatorios">Relatórios</TabsTrigger>
          </TabsList>

          <TabsContent value="pedidos" className="mt-4">
            {isLoading ? (
              <div className="py-10 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
            ) : pedidos.length === 0 ? (
              <p className="text-sm text-muted-foreground py-10 text-center">
                Ainda não recebeste pedidos de financiamento através do Giro.
              </p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
                <div className="space-y-3">
                  {pedidos.map(p => (
                    <button key={p.id} onClick={() => { setSeleccionado(p); setObs(p.notas_analista ?? ''); setValor(String(p.valor_solicitado)); }}
                            className={`w-full text-left rounded-2xl border p-4 transition-colors ${seleccionado?.id === p.id ? 'border-primary bg-primary/5' : 'border-border bg-card hover:border-primary/50'}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-bold">{formatCurrency(Number(p.valor_solicitado))}</p>
                          <p className="text-xs text-muted-foreground">{p.finalidade || 'Capital de giro'}</p>
                        </div>
                        <Badge className={estadoBadge[p.estado] ?? ''} variant="secondary">{p.estado}</Badge>
                      </div>
                      <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1"><Gauge className="w-3 h-3 text-primary" aria-hidden="true" /> Estimativa Giro {p.score_no_pedido ?? '—'}</span>
                        <span>{new Date(p.created_at).toLocaleDateString('pt-AO')}</span>
                      </div>
                    </button>
                  ))}
                </div>

                <div className="rounded-2xl border border-border bg-card p-5">
                  {!seleccionado ? (
                    <p className="text-sm text-muted-foreground">Selecciona um pedido para avaliar.</p>
                  ) : (
                    <div className="space-y-4">
                      <section className="space-y-2 rounded-xl border border-border p-3" aria-label="Documentos anexados ao pedido">
                        <h3 className="text-sm font-semibold">Documentos partilhados</h3>
                        {loadingDocumentos ? (
                          <p className="text-xs text-muted-foreground">A carregar documentos…</p>
                        ) : documentosPedido.length === 0 ? (
                          <p className="text-xs text-muted-foreground">Este pedido não tem documentos associados.</p>
                        ) : documentosPedido.map(documento => (
                          <div key={documento.id} className="flex items-center justify-between gap-3 rounded-lg bg-muted/40 p-2">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium">{documento.file_name}</p>
                              <p className="text-[11px] text-muted-foreground">{documento.tipo.replace(/_/g, ' ')} · {new Date(documento.created_at).toLocaleDateString('pt-AO')}</p>
                            </div>
                            <Button size="icon" variant="ghost" onClick={() => abrirDocumentoPedido(documento.file_path, documento.file_name)} aria-label={`Abrir ${documento.file_name}`}>
                              <Download className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </div>
                        ))}
                      </section>

                      <section className="space-y-3 rounded-xl border border-border p-3" aria-label="Dados financeiros SAF-T autorizados">
                        <div>
                          <h3 className="text-sm font-semibold">Resumo SAF-T revisto</h3>
                          <p className="text-xs text-muted-foreground">Só inclui ficheiros revistos pela administração e anexados a este pedido com autorização activa.</p>
                        </div>
                        {loadingSaft ? (
                          <p className="text-xs text-muted-foreground">A carregar resumo SAF-T…</p>
                        ) : saftPedido.length === 0 ? (
                          <p className="text-xs text-muted-foreground">Este pedido ainda não tem SAF-T revisto e partilhado.</p>
                        ) : (
                          <>
                            {scoreDoDossier && (
                              <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-3 sm:grid-cols-4">
                                <div><p className="text-[11px] text-muted-foreground">Estimativa Giro</p><p className="font-bold">{scoreDoDossier.score} / 1000</p></div>
                                <div><p className="text-[11px] text-muted-foreground">Classe</p><p className="font-bold">{scoreDoDossier.classe}</p></div>
                                <div><p className="text-[11px] text-muted-foreground">Média mensal</p><p className="font-bold">{formatCurrency(scoreDoDossier.mediaMensal)}</p></div>
                                <div><p className="text-[11px] text-muted-foreground">Meses</p><p className="font-bold">{scoreDoDossier.mesesAnalisados}</p></div>
                              </div>
                            )}
                            <div className="space-y-2">
                              {saftPedido.map(upload => (
                                <div key={upload.id} className="flex items-center justify-between gap-3 rounded-lg bg-muted/30 p-2">
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-medium">{upload.file_name}</p>
                                    <p className="text-[11px] text-muted-foreground">{upload.periodo_label || 'Período não indicado'} · {upload.num_documentos} documentos · {formatCurrency(Number(upload.total_vendas))}</p>
                                  </div>
                                  <Button size="icon" variant="ghost" onClick={() => abrirSaftPedido(upload.file_path, upload.file_name)} aria-label={`Abrir ${upload.file_name}`}>
                                    <Download className="h-4 w-4" aria-hidden="true" />
                                  </Button>
                                </div>
                              ))}
                            </div>
                            <p className="text-[11px] text-muted-foreground">Estimativa, não decisão de crédito nem previsão de incumprimento.</p>
                          </>
                        )}
                      </section>

                      <div>
                        <p className="text-xs text-muted-foreground">Valor solicitado</p>
                        <p className="text-2xl font-black">{formatCurrency(Number(seleccionado.valor_solicitado))}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-xl bg-muted/40 p-3">
                          <p className="text-[11px] text-muted-foreground">Estimativa de pontuação</p>
                          <p className="font-black text-lg">{seleccionado.score_no_pedido ?? '—'}</p>
                        </div>
                        <div className="rounded-xl bg-muted/40 p-3">
                          <p className="text-[11px] text-muted-foreground">Limite estimado</p>
                          <p className="font-black text-lg">{seleccionado.valor_sugerido ? formatCurrency(Number(seleccionado.valor_sugerido)) : '—'}</p>
                        </div>
                      </div>

                      <div className="rounded-xl border border-primary/25 bg-primary/5 p-3">
                        <p className="text-xs font-bold text-primary inline-flex items-center gap-1">
                          <TrendingUp className="w-3 h-3" aria-hidden="true" /> Sazonalidade estimada
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                          {melhorMomento(seleccionado.dossier)}
                        </p>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="valor">Valor da decisão (Kz)</Label>
                        <Input id="valor" inputMode="numeric" value={valor} onChange={e => setValor(e.target.value)} />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="obs">Observações</Label>
                        <Textarea id="obs" value={obs} onChange={e => setObs(e.target.value)}
                                  placeholder="Fundamentação da decisão, documentos em falta, condições…" />
                      </div>

                      <div className="grid gap-2 sm:grid-cols-3">
                        <Button onClick={() => agir('aprovado')} disabled={decidir.isPending} className="font-bold">
                          <CheckCircle2 className="w-4 h-4 mr-1" aria-hidden="true" /> Registar aprovação
                        </Button>
                        <Button onClick={() => agir('mais_info')} disabled={decidir.isPending} variant="secondary">
                          <HelpCircle className="w-4 h-4 mr-1" aria-hidden="true" /> Pedir informação
                        </Button>
                        <Button onClick={() => agir('rejeitado')} disabled={decidir.isPending} variant="outline">
                          <XCircle className="w-4 h-4 mr-1" aria-hidden="true" /> Registar rejeição
                        </Button>
                      </div>

                      <p className="rounded-xl bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
                        A decisão e o desembolso são teus. O Giro não aprova crédito nem move dinheiro; regista apenas os dados que recebe.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="politica" className="mt-4 space-y-4">
            <p className="rounded-xl border border-warning/30 bg-warning/15 p-4 text-sm text-warning-foreground">
              Exemplo ilustrativo. A política por caminho de compra ainda não é guardada nesta versão.
            </p>
            <PoliticaFinanciador caminhos={[
              { nome: 'Fornecedor da Rede Giro', aceite: 'Caminho opcional, sujeito à tua decisão.', limite: 'Exemplo ilustrativo · define o limite antes de usar.' },
              { nome: 'Outro fornecedor', aceite: 'O tomador pode escolher um fornecedor fora da rede.', limite: 'Exemplo ilustrativo · validação conforme a tua política.' },
              { nome: 'Compra pelo tomador', aceite: 'Só fica disponível se autorizares este caminho.', limite: 'Exemplo ilustrativo · requer comprovativos adicionais.' },
            ]} />
          </TabsContent>

          <TabsContent value="documentos" className="mt-4 space-y-5">
            <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
              <div>
                <h2 className="font-bold flex items-center gap-2">
                  <FileText className="w-4 h-4 text-primary" /> Definir documentos para pedidos de crédito
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Os utilizadores verão esta lista quando seleccionarem o teu banco. Podes também incluir um modelo de texto para pré-visualização.
                </p>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="requirement-title">Documento</Label>
                  <Input id="requirement-title" value={requisitoTitle}
                    onChange={event => setRequisitoTitle(event.target.value)}
                    placeholder="Ex.: Declaração de rendimentos" maxLength={120} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="requirement-description">Descrição ou instruções</Label>
                  <Input id="requirement-description" value={requisitoDescription}
                    onChange={event => setRequisitoDescription(event.target.value)}
                    placeholder="Indica o período ou formato aceite" maxLength={500} />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="requirement-template">Modelo ou conteúdo de exemplo</Label>
                <Textarea id="requirement-template" value={requisitoTemplate}
                  onChange={event => setRequisitoTemplate(event.target.value)}
                  placeholder={'Escreve aqui o modelo que o cliente deve preencher ou consultar.\nExemplo: Nome da empresa: ____\nNIF: ____\nPeríodo: ____'}
                  rows={5} maxLength={10000} />
              </div>
              <div className="flex items-center justify-between gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={requisitoRequired}
                    onCheckedChange={checked => setRequisitoRequired(checked === true)} />
                  Obrigatório para o pedido
                </label>
                <Button onClick={guardarRequisito} disabled={savingRequirement}>
                  {savingRequirement ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
                  Adicionar documento
                </Button>
              </div>
            </div>

            <div className="space-y-3">
              {requisitos.length === 0 ? (
                <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                  Ainda não definiste documentos necessários para os pedidos.
                </p>
              ) : requisitos.map(requisito => (
                <div key={requisito.id} className="rounded-xl border border-border bg-card p-4 flex flex-wrap items-center gap-3">
                  <FileText className="w-4 h-4 text-primary shrink-0" />
                  <div className="flex-1 min-w-[180px]">
                    <p className="font-semibold text-sm">{requisito.title}</p>
                    <p className="text-xs text-muted-foreground">{requisito.description || 'Sem instruções adicionais.'}</p>
                  </div>
                  <Badge variant={requisito.required ? 'default' : 'secondary'}>
                    {requisito.required ? 'Obrigatório' : 'Opcional'}
                  </Badge>
                  {requisito.template_content && (
                    <Button size="sm" variant="outline" onClick={() => setPreviewRequirement(requisito)}>
                      <Eye className="w-4 h-4 mr-1" /> Pré-visualizar modelo
                    </Button>
                  )}
                  <Button size="icon" variant="ghost" aria-label={`Remover ${requisito.title}`}
                    onClick={() => removerRequisito(requisito.id)}>
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="creditos" className="mt-4 space-y-3">
            {desembolsos.length === 0 ? (
              <p className="text-sm text-muted-foreground py-10 text-center">Ainda não há desembolsos registados.</p>
            ) : desembolsos.map(d => (
              <div key={d.id} className="rounded-2xl border border-border bg-card p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold">{formatCurrency(Number(d.valor))}</p>
                  <p className="text-xs text-muted-foreground">
                    IBAN {d.iban_destino || '—'} · {d.banco_destino || 'Banco não indicado'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className={estadoBadge[d.estado] ?? ''}>{d.estado}</Badge>
                  {d.estado !== 'pago' && (
                    <Button size="sm" variant="outline" onClick={() => actualizar.mutate({ id: d.id, estado: 'em_curso' })}>Registar estado: em curso</Button>
                  )}
                  {d.estado !== 'pago' && (
                    <Button size="sm" onClick={() => actualizar.mutate({ id: d.id, estado: 'pago' })}>Registar estado: pago</Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => actualizar.mutate({ id: d.id, estado: 'incumprido' })}>Registar incumprimento</Button>
                </div>
              </div>
            ))}
          </TabsContent>

          <TabsContent value="eventos" className="mt-4 space-y-2">
            <p className="rounded-xl border border-warning/30 bg-warning/15 p-4 text-sm text-warning-foreground">
              Estes registos mostram decisões e alterações de estado submetidas na plataforma, não leituras de dossier. Links de leitura com validade e revogação ainda não estão disponíveis nesta versão.
            </p>
            <section className="rounded-3xl border bg-card p-5" aria-labelledby="eventos-giro-titulo">
              <h2 id="eventos-giro-titulo" className="font-display text-lg font-semibold">Registo de eventos</h2>
              {eventos.length === 0 ? (
                <p className="mt-3 rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground">Ainda não há eventos registados para esta instituição.</p>
              ) : (
                <ol className="mt-4 divide-y divide-border">
                  {eventos.map(evento => (
                    <li key={evento.id} className="flex flex-col gap-1 py-3 first:pt-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                      <div>
                        <p className="text-sm font-medium">{evento.tipo.replace(/_/g, ' ')}</p>
                        <p className="text-xs text-muted-foreground">
                          {evento.actor_user_id ? `Utilizador · ${evento.actor_user_id.slice(0, 8)}` : 'Autor não registado'}
                          {evento.pedido_id ? ` · Pedido · ${evento.pedido_id.slice(0, 8)}` : ''}
                        </p>
                      </div>
                      <time dateTime={evento.created_at} className="shrink-0 text-xs text-muted-foreground">
                        {new Date(evento.created_at).toLocaleString('pt-AO')}
                      </time>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </TabsContent>

          <TabsContent value="relatorios" className="mt-4">
            <div className="rounded-3xl border border-dashed p-6">
              <h2 className="font-display text-lg font-semibold">Relatório mensal</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                O relatório mensal ainda não está disponível. Os valores apresentados não substituem a tua análise de crédito.
              </p>
            </div>
          </TabsContent>
        </Tabs>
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
