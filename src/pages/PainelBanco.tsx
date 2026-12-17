import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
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
  useActualizarDesembolso, useGiroEventos, useRequisitosBanco,
  useReembolsosBanco, useRegistarCronogramaReembolso, useValidarComprovativoReembolso,
  type PedidoBanco, type ReembolsoPagamento, type ReembolsoParcela,
  type RequisitoDocumentoCredito,
} from '@/hooks/useBanco';
import { formatCurrency, formatDate } from '@/lib/format';
import { calcularScore } from '@/lib/credit-score';
import type { SaftMonth } from '@/lib/saft-parse';
import { PoliticaFinanciador } from '@/components/giro/dossier';
import {
  Landmark, Gauge, TrendingUp, CheckCircle2, XCircle, HelpCircle,
  Banknote, Activity, CalendarClock, Loader2, FileText, Plus, Trash2, Eye,
  Download, ClipboardList, ScrollText, ListChecks, ChartNoAxesCombined, ArrowRight,
  ShieldCheck, LockKeyhole, TriangleAlert, Printer,
} from 'lucide-react';
import { toast } from 'sonner';

const TIPOS_FINANCIADOR: Record<string, string> = {
  banco: 'Banco',
  microcredito: 'Sociedade de microcrédito',
  outro: 'Outro financiador',
};

function tipoFinanciador(registo: object): string | null {
  const tipo = Reflect.get(registo, 'tipo');
  return typeof tipo === 'string' ? TIPOS_FINANCIADOR[tipo] ?? tipo : null;
}

const FERRAMENTAS_FINANCIADOR = [
  {
    separador: 'pedidos',
    titulo: 'Analisar pedidos',
    descricao: 'Consultar documentos partilhados e registar uma decisão.',
    icon: ClipboardList,
  },
  {
    separador: 'documentos',
    titulo: 'Definir documentos',
    descricao: 'Publicar os documentos que pedes em cada candidatura.',
    icon: FileText,
  },
  {
    separador: 'politica',
    titulo: 'Consultar política',
    descricao: 'Ver os caminhos de compra; esta política é ilustrativa e ainda não fica guardada.',
    icon: ScrollText,
  },
  {
    separador: 'creditos',
    titulo: 'Acompanhar desembolsos',
    descricao: 'Registar estados, calendários e validar comprovativos de reembolso.',
    icon: ListChecks,
  },
  {
    separador: 'eventos',
    titulo: 'Ver eventos da Aptus',
    descricao: 'Consultar os eventos associados à instituição.',
    icon: Activity,
  },
  {
    separador: 'relatorios',
    titulo: 'Relatórios mensais',
    descricao: 'Ainda não disponível nesta versão.',
    icon: ChartNoAxesCombined,
    indisponivel: true,
  },
] as const;

const estadoBadge: Record<string, string> = {
  pendente: 'bg-muted text-muted-foreground',
  aprovado: 'bg-primary/15 text-primary-ink',
  rejeitado: 'bg-destructive/15 text-destructive',
  mais_info: 'bg-secondary text-secondary-foreground',
  em_curso: 'bg-primary/15 text-primary-ink',
  pago: 'bg-primary/15 text-primary-ink',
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
    : bancoProprio?.ativo ? bancoProprio : null;
  const { data: pedidos = [], isLoading } = usePedidosBanco(banco?.id);
  const { data: desembolsos = [] } = useDesembolsosBanco(banco?.id);
  const {
    data: parcelasReembolso = [],
    isLoading: carregandoReembolsos,
    isError: erroReembolsos,
  } = useReembolsosBanco(desembolsos);
  const { data: eventos = [] } = useGiroEventos(banco?.id);
  const { data: requisitos = [] } = useRequisitosBanco(banco?.id, true);
  const decidir = useDecidirPedido();
  const actualizar = useActualizarDesembolso();
  const registarCronograma = useRegistarCronogramaReembolso();
  const validarComprovativo = useValidarComprovativoReembolso();
  const queryClient = useQueryClient();
  const [separadorActivo, setSeparadorActivo] = useState('pedidos');
  const [demoSeparador, setDemoSeparador] = useState('dossier');
  const [seleccionado, setSeleccionado] = useState<PedidoBanco | null>(null);
  const [obs, setObs] = useState('');
  const [valor, setValor] = useState('');
  const [prazoMeses, setPrazoMeses] = useState('');
  const [taxaJuro, setTaxaJuro] = useState('0');
  const [taxaJuroPeriodo, setTaxaJuroPeriodo] = useState('sem_juros');
  const [desembolsoParaCronograma, setDesembolsoParaCronograma] = useState<string | null>(null);
  const [parcelasCronograma, setParcelasCronograma] = useState<
    { data_vencimento: string; valor_capital: string; valor_juros: string }[]
  >([]);
  const [notasReembolso, setNotasReembolso] = useState<Record<string, string>>({});
  const [requisitoTitle, setRequisitoTitle] = useState('');
  const [requisitoDescription, setRequisitoDescription] = useState('');
  const [requisitoTemplate, setRequisitoTemplate] = useState('');
  const [requisitoRequired, setRequisitoRequired] = useState(true);
  const [previewRequirement, setPreviewRequirement] = useState<RequisitoDocumentoCredito | null>(null);
  const [savingRequirement, setSavingRequirement] = useState(false);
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

  if (loadingBanco) {
    return <MainLayout><div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary-ink" /></div></MainLayout>;
  }

  if (!banco) {
    return (
      <MainLayout>
        <div className="space-y-6">
          <div className="space-y-3">
            <Badge variant="secondary">Exemplo ilustrativo</Badge>
            <h1 className="flex items-center gap-2 font-display text-2xl font-semibold md:text-3xl">
              <Landmark className="h-6 w-6 text-primary-ink" aria-hidden="true" />
              Painel do financiador
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Pré-visualização completa do percurso institucional: dossier, decisão, desembolso, reembolso e auditoria.
              Todos os dados são exemplos e nenhuma ação altera dados reais.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { icon: ClipboardList, label: 'Pedidos recebidos', valor: '3' },
              { icon: Banknote, label: 'Em análise', valor: '2' },
              { icon: CalendarClock, label: 'Desembolsos ilustrativos', valor: '1' },
            ].map(({ icon: Icon, label, valor }) => (
              <div key={label} className="rounded-2xl border border-border bg-card p-5">
                <Icon className="mb-2 h-4 w-4 text-primary-ink" aria-hidden="true" />
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="text-xl font-semibold">{valor}</p>
              </div>
            ))}
          </div>

          <Tabs value={demoSeparador} onValueChange={setDemoSeparador}>
            <TabsList className="h-auto w-full flex-wrap justify-start gap-1 sm:w-auto">
              <TabsTrigger value="dossier">Dossier</TabsTrigger>
              <TabsTrigger value="decisao">Decisão</TabsTrigger>
              <TabsTrigger value="desembolso">Desembolso</TabsTrigger>
              <TabsTrigger value="reembolso">Reembolso</TabsTrigger>
              <TabsTrigger value="acessos">Acessos</TabsTrigger>
              <TabsTrigger value="alertas">Alertas</TabsTrigger>
            </TabsList>

            <TabsContent value="dossier" className="mt-4">
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
                <div className="space-y-3">
                  {[
                    { empresa: 'Comercial Lunda, Lda.', valor: '12.500.000 AOA', estado: 'Pendente', finalidade: 'Compra de mercadoria', score: '742' },
                    { empresa: 'Serviços Maianga, SA', valor: '8.200.000 AOA', estado: 'Mais informação', finalidade: 'Capital de giro', score: '681' },
                    { empresa: 'Agro Viana, Lda.', valor: '20.000.000 AOA', estado: 'Pendente', finalidade: 'Equipamento produtivo', score: '716' },
                  ].map(pedido => (
                    <div key={pedido.empresa} className="rounded-2xl border border-border bg-card p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold">{pedido.empresa}</p>
                          <p className="text-xs text-muted-foreground">{pedido.finalidade}</p>
                        </div>
                        <Badge variant="secondary">{pedido.estado}</Badge>
                      </div>
                      <p className="mt-3 text-sm font-semibold">{pedido.valor}</p>
                      <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Gauge className="h-3 w-3 text-primary-ink" aria-hidden="true" />
                        Estimativa do score: {pedido.score}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl border border-border bg-card p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Badge variant="secondary">Exemplo ilustrativo</Badge>
                      <h2 className="mt-3 font-display text-xl font-semibold">Comercial Lunda, Lda.</h2>
                      <p className="text-sm text-muted-foreground">Pedido PL-2026-041 · 12 meses de histórico</p>
                    </div>
                    <ShieldCheck className="h-7 w-7 text-primary-ink" aria-hidden="true" />
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    {[
                      { label: 'Estimativa de score', valor: '742 / 1000' },
                      { label: 'Faturação média', valor: '9.8M AOA' },
                      { label: 'Mês de pico', valor: 'Dezembro' },
                      { label: 'Conformidade', valor: 'Validada' },
                    ].map(item => (
                      <div key={item.label} className="rounded-xl bg-muted/40 p-3">
                        <p className="text-xs text-muted-foreground">{item.label}</p>
                        <p className="mt-1 text-sm font-semibold">{item.valor}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 space-y-2">
                    {[
                      ['SAF-T validado', 'validado'],
                      ['Certidão fiscal', 'validado'],
                      ['Proforma do fornecedor', 'validado'],
                      ['Comprovativo bancário', 'em_validacao'],
                    ].map(([nome, estado]) => (
                      <div key={nome} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm">
                        <span className="flex items-center gap-2"><FileText className="h-4 w-4 text-primary-ink" aria-hidden="true" />{nome}</span>
                        <Badge variant={estado === 'validado' ? 'default' : 'secondary'}>{estado === 'validado' ? 'Validado' : 'Em validação'}</Badge>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="decisao" className="mt-4">
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-border bg-card p-5">
                  <h2 className="font-display text-lg font-semibold">Análise da instituição</h2>
                  <div className="mt-4 space-y-3 text-sm">
                    <div className="rounded-xl border border-border p-3">
                      <p className="font-semibold">Capacidade observada</p>
                      <p className="mt-1 text-muted-foreground">Faturação consistente; pico concentrado no último trimestre.</p>
                    </div>
                    <div className="rounded-xl border border-border p-3">
                      <p className="font-semibold">Uso recomendado</p>
                      <p className="mt-1 text-muted-foreground">Rede Aptus, até 12.500.000 AOA, condicionado ao comprovativo bancário.</p>
                    </div>
                    <div className="rounded-xl border border-border p-3">
                      <p className="font-semibold">Verificação pendente</p>
                      <p className="mt-1 text-muted-foreground">Confirmar titularidade da conta e correspondência da proforma com o pedido.</p>
                    </div>
                  </div>
                </div>
                <div className="rounded-2xl border border-border bg-card p-5">
                  <h2 className="font-display text-lg font-semibold">Decisão ilustrativa</h2>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2"><Label>Valor aprovado</Label><Input className="rounded-xl" value="12.500.000 AOA" readOnly /></div>
                    <div className="space-y-2"><Label>Prazo</Label><Input className="rounded-xl" value="12 meses" readOnly /></div>
                  </div>
                  <div className="mt-3 space-y-2"><Label>Observações</Label><Textarea className="rounded-xl" value="Aprovado sujeito à confirmação do comprovativo bancário e ao fornecedor seleccionado." readOnly /></div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button onClick={() => toast.success('Exemplo: decisão aprovada registada nesta pré-visualização.')}>
                      <CheckCircle2 className="mr-2 h-4 w-4" aria-hidden="true" /> Aprovar
                    </Button>
                    <Button variant="outline" onClick={() => toast('Exemplo: pedido enviado para mais informação.')}>
                      <HelpCircle className="mr-2 h-4 w-4" aria-hidden="true" /> Pedir informação
                    </Button>
                    <Button variant="outline" onClick={() => toast.error('Exemplo ilustrativo: pedido rejeitado.')}>
                      <XCircle className="mr-2 h-4 w-4" aria-hidden="true" /> Rejeitar
                    </Button>
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="desembolso" className="mt-4">
              <div className="rounded-2xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-semibold">Desembolso ilustrativo</h2>
                    <p className="text-sm text-muted-foreground">D-2026-089 · Comercial Lunda, Lda.</p>
                  </div>
                  <Badge>Em curso</Badge>
                </div>
                <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    ['Valor', '12.500.000 AOA'],
                    ['Destino', 'Banco autorizado'],
                    ['Estado', 'A aguardar confirmação'],
                    ['Prazo', '12 meses'],
                  ].map(([label, valor]) => (
                    <div key={label} className="rounded-xl border border-border p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 font-semibold">{valor}</p></div>
                  ))}
                </div>
                <Button className="mt-5" onClick={() => toast.success('Exemplo: comprovativo de desembolso associado.')}>
                  <LockKeyhole className="mr-2 h-4 w-4" aria-hidden="true" /> Associar comprovativo
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="reembolso" className="mt-4">
              <div className="rounded-2xl border border-border bg-card p-5">
                <h2 className="font-display text-lg font-semibold">Calendário ilustrativo</h2>
                <div className="mt-4 space-y-2">
                  {[
                    ['20 Jan 2027', '1.041.667 AOA', 'Confirmado'],
                    ['20 Fev 2027', '1.041.667 AOA', 'Previsto'],
                    ['20 Mar 2027', '1.041.667 AOA', 'Previsto'],
                  ].map(([data, valor, estado]) => (
                    <div key={data} className="grid grid-cols-[1fr_auto] items-center gap-3 rounded-xl border border-border p-3 text-sm sm:grid-cols-[1fr_1fr_auto]">
                      <time>{data}</time><span className="font-semibold">{valor}</span><Badge variant={estado === 'Confirmado' ? 'default' : 'secondary'}>{estado}</Badge>
                    </div>
                  ))}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="acessos" className="mt-4">
              <div className="rounded-2xl border border-border bg-card p-5">
                <h2 className="font-display text-lg font-semibold">Últimos acessos ao dossier</h2>
                <div className="mt-4 divide-y divide-border">
                  {[
                    ['Analista 01', 'Dossier e SAF-T', '20/11/2026 21:40'],
                    ['Gestor de crédito', 'Política e proforma', '20/11/2026 20:18'],
                    ['Responsável da conformidade', 'Certidão fiscal', '20/11/2026 18:52'],
                  ].map(([autor, detalhe, data]) => (
                    <div key={autor} className="flex items-center justify-between gap-4 py-3">
                      <div><p className="text-sm font-medium">{autor}</p><p className="text-xs text-muted-foreground">{detalhe}</p></div>
                      <time className="text-xs text-muted-foreground">{data}</time>
                    </div>
                  ))}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="alertas" className="mt-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { titulo: 'Comprovativo em falta', detalhe: 'O desembolso fica condicionado.', severidade: 'warning' },
                  { titulo: 'Sazonalidade concentrada', detalhe: 'Validar o pico observado no último trimestre.', severidade: 'warning' },
                  { titulo: 'Fornecedor verificado', detalhe: 'A proforma pertence a um fornecedor da rede.', severidade: 'ok' },
                ].map(alerta => (
                  <div key={alerta.titulo} className="flex items-start gap-3 rounded-2xl border border-border bg-card p-4">
                    {alerta.severidade === 'ok'
                      ? <CheckCircle2 className="h-5 w-5 shrink-0 text-primary-ink" aria-hidden="true" />
                      : <TriangleAlert className="h-5 w-5 shrink-0 text-warning-foreground" aria-hidden="true" />}
                    <div><p className="font-semibold">{alerta.titulo}</p><p className="mt-1 text-sm text-muted-foreground">{alerta.detalhe}</p></div>
                  </div>
                ))}
              </div>
            </TabsContent>
          </Tabs>

          <div className="flex flex-col gap-3 rounded-2xl bg-primary p-6 text-primary-foreground sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-semibold">Quer usar o painel real?</h2>
              <p className="mt-1 text-sm text-primary-foreground/85">Entra ou cria uma conta associada a um financiador autorizado.</p>
            </div>
            <div className="flex gap-2">
              <Button asChild variant="secondary" size="sm" className="rounded-full">
                <Link to="/login">Entrar</Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="rounded-full border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10">
                <Link to="/registar">Criar conta</Link>
              </Button>
            </div>
          </div>

          {isAdminBankPreview ? (
            <div className="space-y-3">
              <p className="text-muted-foreground">Escolhe a instituição que queres pré-visualizar como administrador.</p>
              <Select value={bancoSeleccionadoAdmin} onValueChange={setBancoSeleccionadoAdmin}>
                <SelectTrigger><SelectValue placeholder="Seleccionar instituição financeira" /></SelectTrigger>
                <SelectContent>
                  {bancos.map(item => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.nome} · {tipoFinanciador(item) ?? 'Tipo por confirmar'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {bancos.length === 0 && <p className="text-sm text-muted-foreground">Não existem instituições activas para pré-visualizar.</p>}
            </div>
          ) : (
            <p className="text-muted-foreground">
              Esta área é exclusiva para instituições financeiras registadas na Aptus. A tua conta
              ainda não está associada a nenhuma instituição parceira.
            </p>
          )}
        </div>
      </MainLayout>
    );
  }

  const totalConcedido = desembolsos.reduce((s, d) => s + Number(d.valor || 0), 0);

  const agir = (decisao: 'aprovado' | 'rejeitado' | 'mais_info') => {
    if (!seleccionado) return;
    const prazo = Number(prazoMeses);
    const taxaTexto = taxaJuro.trim().replace(',', '.');
    const taxa = Number(taxaTexto);
    if (decisao === 'aprovado' && (!Number.isInteger(prazo) || prazo < 1 || prazo > 600)) {
      toast.error('Indica o prazo contratual em meses, entre 1 e 600.');
      return;
    }
    if (decisao === 'aprovado' && (!taxaTexto || !Number.isFinite(taxa) || taxa < 0)) {
      toast.error('Indica a taxa de juro conforme consta do contrato.');
      return;
    }
    if (decisao === 'aprovado' && taxaJuroPeriodo === 'sem_juros' && taxa !== 0) {
      toast.error('Indica taxa zero quando o contrato não prevê juros.');
      return;
    }
    decidir.mutate({
      pedido: seleccionado,
      decisao,
      observacoes: obs,
      valorAprovado: decisao === 'aprovado'
        ? Number(valor || seleccionado.valor_solicitado)
        : undefined,
      prazoMeses: decisao === 'aprovado' ? prazo : undefined,
      taxaJuro: decisao === 'aprovado' ? taxa : undefined,
      taxaJuroPeriodo: decisao === 'aprovado' ? taxaJuroPeriodo : undefined,
    }, { onSuccess: () => {
      setSeleccionado(null);
      setObs('');
      setValor('');
      setPrazoMeses('');
      setTaxaJuro('0');
      setTaxaJuroPeriodo('sem_juros');
    } });
  };

  const iniciarCronograma = (desembolsoId: string) => {
    setDesembolsoParaCronograma(desembolsoId);
    setParcelasCronograma([{ data_vencimento: '', valor_capital: '', valor_juros: '0' }]);
  };

  const guardarCronograma = () => {
    if (!desembolsoParaCronograma) return;
    const parcelas = parcelasCronograma.map(parcela => ({
      data_vencimento: parcela.data_vencimento,
      valor_capital: Number(parcela.valor_capital.replace(/\s/g, '').replace(',', '.')),
      valor_juros: Number(parcela.valor_juros.replace(/\s/g, '').replace(',', '.')),
    }));
    if (parcelasCronograma.some(parcela =>
      !parcela.data_vencimento ||
      !parcela.valor_capital.trim() ||
      !parcela.valor_juros.trim()
    ) || parcelas.some(parcela =>
      !Number.isFinite(parcela.valor_capital) ||
      !Number.isFinite(parcela.valor_juros)
    )) {
      toast.error('Preenche a data, o capital e os juros de cada prestação conforme o contrato.');
      return;
    }
    registarCronograma.mutate(
      { desembolsoId: desembolsoParaCronograma, parcelas },
      { onSuccess: () => {
        setDesembolsoParaCronograma(null);
        setParcelasCronograma([]);
      } },
    );
  };

  const abrirComprovativoReembolso = async (path: string) => {
    const { data, error } = await supabase.storage
      .from('documentos-adicionais')
      .createSignedUrl(path, 300);
    if (error || !data) {
      toast.error('Não foi possível abrir o comprovativo deste reembolso.');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  const reverComprovativoReembolso = (pagamentoId: string, decisao: 'confirmado' | 'rejeitado') => {
    const nota = notasReembolso[pagamentoId]?.trim() ?? '';
    if (decisao === 'rejeitado' && !nota) {
      toast.error('Indica o motivo da rejeição para o tomador saber como resolver.');
      return;
    }
    validarComprovativo.mutate({ pagamentoId, decisao, notas: nota || undefined });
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
        <div className="space-y-2">
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight flex items-center gap-2">
            <Landmark className="w-6 h-6 text-primary-ink" aria-hidden="true" /> {banco.nome}
          </h1>
          <Badge variant="secondary">
            {tipoFinanciador(banco) ?? 'Tipo institucional por confirmar'}
          </Badge>
          {!tipoFinanciador(banco) && (
            <p className="text-xs text-warning-foreground">
              Pede à administração para confirmar se esta instituição é um banco ou uma sociedade de microcrédito.
            </p>
          )}
          <p className="text-muted-foreground text-sm">
            A decisão e o desembolso cabem ao financiador. A Aptus regista as informações introduzidas na plataforma.
          </p>
          {isAdminBankPreview && bancos.length > 1 && (
            <Select value={banco.id} onValueChange={setBancoSeleccionadoAdmin}>
              <SelectTrigger className="mt-3 max-w-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                {bancos.map(item => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.nome} · {tipoFinanciador(item) ?? 'Tipo por confirmar'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <section aria-labelledby="ferramentas-financiador">
          <div className="mb-3">
            <h2 id="ferramentas-financiador" className="font-display text-lg font-semibold">Funções do painel</h2>
            <p className="text-sm text-muted-foreground">Escolhe uma tarefa para abrir a respectiva área.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {FERRAMENTAS_FINANCIADOR.map(({ separador, titulo, descricao, icon: Icon, ...rest }) => {
              const indisponivel = 'indisponivel' in rest && rest.indisponivel;
              return (
                <button
                  key={separador}
                  type="button"
                  onClick={() => setSeparadorActivo(separador)}
                  aria-label={`${titulo}${indisponivel ? ' — ainda não disponível' : ''}`}
                  className="flex min-h-28 items-start gap-3 rounded-2xl border border-border bg-card p-4 text-left transition-colors hover:border-primary/50 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary-ink" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2 font-semibold">
                      {titulo}
                      {!indisponivel && <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                    </span>
                    <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{descricao}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { icon: Activity, label: 'Pedidos recebidos', valor: String(pedidos.length) },
            { icon: Banknote, label: 'Desembolsos registados', valor: formatCurrency(totalConcedido) },
            { icon: CalendarClock, label: 'Em curso', valor: String(desembolsos.filter(d => d.estado === 'em_curso' || d.estado === 'pendente').length) },
          ].map(({ icon: I, label, valor: v }) => (
            <div key={label} className="rounded-2xl border border-border bg-card p-5">
              <I className="w-4 h-4 text-primary-ink mb-2" aria-hidden="true" />
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="text-xl font-semibold">{v}</p>
            </div>
          ))}
        </div>

        <Tabs value={separadorActivo} onValueChange={setSeparadorActivo}>
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1 sm:w-auto">
            <TabsTrigger value="pedidos">Pedidos recebidos</TabsTrigger>
            <TabsTrigger value="politica">Política</TabsTrigger>
            <TabsTrigger value="documentos">Documentos necessários</TabsTrigger>
            <TabsTrigger value="creditos">Desembolsos registados</TabsTrigger>
            <TabsTrigger value="eventos">Eventos da Aptus</TabsTrigger>
            <TabsTrigger value="relatorios">Relatórios</TabsTrigger>
          </TabsList>

          <TabsContent value="pedidos" className="mt-4">
            {isLoading ? (
              <div className="py-10 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-primary-ink" /></div>
            ) : pedidos.length === 0 ? (
              <p className="text-sm text-muted-foreground py-10 text-center">
                Ainda não recebeste pedidos de financiamento através da Aptus.
              </p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
                <div className="space-y-3">
                  {pedidos.map(p => (
                    <button key={p.id} onClick={() => {
                      setSeleccionado(p);
                      setObs(p.notas_analista ?? '');
                      setValor(String(p.valor_solicitado));
                      setPrazoMeses('');
                      setTaxaJuro('0');
                      setTaxaJuroPeriodo('sem_juros');
                    }}
                            className={`w-full text-left rounded-2xl border p-4 transition-colors ${seleccionado?.id === p.id ? 'border-primary bg-primary/5' : 'border-border bg-card hover:border-primary/50'}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold">{formatCurrency(Number(p.valor_solicitado))}</p>
                          <p className="text-xs text-muted-foreground">{p.finalidade || 'Capital de giro'}</p>
                        </div>
                        <Badge className={estadoBadge[p.estado] ?? ''} variant="secondary">{p.estado}</Badge>
                      </div>
                      <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1"><Gauge className="w-3 h-3 text-primary-ink" aria-hidden="true" /> Estimativa Aptus {p.score_no_pedido ?? '—'}</span>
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
                                <div><p className="text-[11px] text-muted-foreground">Estimativa Aptus</p><p className="font-semibold">{scoreDoDossier.score} / 1000</p></div>
                                <div><p className="text-[11px] text-muted-foreground">Classe</p><p className="font-semibold">{scoreDoDossier.classe}</p></div>
                                <div><p className="text-[11px] text-muted-foreground">Média mensal</p><p className="font-semibold">{formatCurrency(scoreDoDossier.mediaMensal)}</p></div>
                                <div><p className="text-[11px] text-muted-foreground">Meses</p><p className="font-semibold">{scoreDoDossier.mesesAnalisados}</p></div>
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
                        <p className="text-2xl font-semibold">{formatCurrency(Number(seleccionado.valor_solicitado))}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-xl bg-muted/40 p-3">
                          <p className="text-[11px] text-muted-foreground">Estimativa de pontuação</p>
                          <p className="font-semibold text-lg">{seleccionado.score_no_pedido ?? '—'}</p>
                        </div>
                        <div className="rounded-xl bg-muted/40 p-3">
                          <p className="text-[11px] text-muted-foreground">Limite estimado</p>
                          <p className="font-semibold text-lg">{seleccionado.valor_sugerido ? formatCurrency(Number(seleccionado.valor_sugerido)) : '—'}</p>
                        </div>
                      </div>

                      <div className="rounded-xl border border-primary/25 bg-primary/5 p-3">
                        <p className="text-xs font-semibold text-primary-ink inline-flex items-center gap-1">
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

                      <fieldset className="space-y-3 rounded-xl border border-border p-3">
                        <legend className="px-1 text-sm font-semibold">Condições do contrato</legend>
                        <p className="text-xs text-muted-foreground">
                          Regista o prazo e a taxa acordados. A Aptus não calcula juros nem cria prestações automaticamente.
                        </p>
                        <div className="grid gap-3 sm:grid-cols-3">
                          <div className="space-y-2">
                            <Label htmlFor="prazo-meses">Prazo (meses)</Label>
                            <Input id="prazo-meses" type="number" min="1" max="600" value={prazoMeses} onChange={e => setPrazoMeses(e.target.value)} />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="taxa-juro">Taxa (%)</Label>
                            <Input id="taxa-juro" type="number" min="0" step="0.01" value={taxaJuro} onChange={e => setTaxaJuro(e.target.value)} />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="periodo-taxa">Periodicidade contratual</Label>
                            <Select value={taxaJuroPeriodo} onValueChange={periodo => {
                              setTaxaJuroPeriodo(periodo);
                              if (periodo === 'sem_juros') setTaxaJuro('0');
                            }}>
                              <SelectTrigger id="periodo-taxa"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="sem_juros">Sem juros</SelectItem>
                                <SelectItem value="mensal">Mensal</SelectItem>
                                <SelectItem value="anual">Anual</SelectItem>
                                <SelectItem value="flat">Flat</SelectItem>
                                <SelectItem value="outro">Outra</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </fieldset>

                      <div className="space-y-2">
                        <Label htmlFor="obs">Observações</Label>
                        <Textarea id="obs" value={obs} onChange={e => setObs(e.target.value)}
                                  placeholder="Fundamentação da decisão, documentos em falta, condições…" />
                      </div>

                      <div className="grid gap-2 sm:grid-cols-3">
                        <Button onClick={() => agir('aprovado')} disabled={decidir.isPending} className="font-semibold">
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
                        A decisão e o desembolso são teus. A Aptus não aprova crédito nem movimenta dinheiro; regista apenas os dados que recebe.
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
              { nome: 'Fornecedor da Rede Aptus', aceite: 'Caminho opcional, sujeito à tua decisão.', limite: 'Exemplo ilustrativo · define o limite antes de usar.' },
              { nome: 'Outro fornecedor', aceite: 'O tomador pode escolher um fornecedor fora da rede.', limite: 'Exemplo ilustrativo · validação conforme a tua política.' },
              { nome: 'Compra pelo tomador', aceite: 'Só fica disponível se autorizares este caminho.', limite: 'Exemplo ilustrativo · requer comprovativos adicionais.' },
            ]} />
          </TabsContent>

          <TabsContent value="documentos" className="mt-4 space-y-5">
            <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
              <div>
                <h2 className="font-semibold flex items-center gap-2">
                  <FileText className="w-4 h-4 text-primary-ink" /> Definir documentos para pedidos de crédito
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
                  <FileText className="w-4 h-4 text-primary-ink shrink-0" />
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
            {erroReembolsos && (
              <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                Não foi possível carregar os calendários de reembolso. Actualiza a página antes de fazer alterações.
              </p>
            )}
            {desembolsos.length === 0 ? (
              <p className="text-sm text-muted-foreground py-10 text-center">Ainda não há desembolsos registados.</p>
            ) : desembolsos.map(d => {
              const parcelas = parcelasReembolso.filter(parcela => parcela.desembolso_id === d.id);
              return (
                <article key={d.id} className="space-y-4 rounded-2xl border border-border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold">{formatCurrency(Number(d.valor))}</p>
                      <p className="text-xs text-muted-foreground">
                        IBAN {d.iban_destino || '—'} · {d.banco_destino || 'Banco não indicado'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary" className={estadoBadge[d.estado] ?? ''}>{d.estado}</Badge>
                      {!d.pago_em && (
                        <Button size="sm" variant="outline" onClick={() => actualizar.mutate({ id: d.id, estado: 'em_curso' })}>Registar estado: em curso</Button>
                      )}
                      {!d.pago_em && (
                        <Button size="sm" onClick={() => actualizar.mutate({ id: d.id, estado: 'pago' })}>Registar estado: pago</Button>
                      )}
                      {!!d.pago_em && d.estado !== 'incumprido' && (
                        <Button size="sm" variant="ghost" onClick={() => actualizar.mutate({ id: d.id, estado: 'incumprido' })}>Registar incumprimento</Button>
                      )}
                    </div>
                  </div>

                  {!!d.pago_em && carregandoReembolsos && (
                    <p className="rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground">A carregar o calendário contratual…</p>
                  )}

                  {!!d.pago_em && !carregandoReembolsos && !erroReembolsos && parcelas.length === 0 && (
                    <div className="space-y-3 rounded-xl bg-muted/40 p-3">
                      <p className="text-sm text-muted-foreground">
                        Regista as prestações exactamente como constam do contrato. A Aptus não calcula os juros.
                      </p>
                      {desembolsoParaCronograma === d.id ? (
                        <div className="space-y-3">
                          {parcelasCronograma.map((parcela, index) => (
                            <fieldset key={index} className="grid gap-3 rounded-xl border bg-card p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                              <legend className="px-1 text-xs font-medium">Prestação {index + 1}</legend>
                              <div className="space-y-1">
                                <Label htmlFor={`vencimento-${d.id}-${index}`}>Vencimento</Label>
                                <Input id={`vencimento-${d.id}-${index}`} type="date" min={d.pago_em?.slice(0, 10)} value={parcela.data_vencimento}
                                  onChange={e => setParcelasCronograma(items => items.map((item, i) => i === index ? { ...item, data_vencimento: e.target.value } : item))} />
                              </div>
                              <div className="space-y-1">
                                <Label htmlFor={`capital-${d.id}-${index}`}>Capital (Kz)</Label>
                                <Input id={`capital-${d.id}-${index}`} type="number" min="0" step="0.01" value={parcela.valor_capital}
                                  onChange={e => setParcelasCronograma(items => items.map((item, i) => i === index ? { ...item, valor_capital: e.target.value } : item))} />
                              </div>
                              <div className="space-y-1">
                                <Label htmlFor={`juros-${d.id}-${index}`}>Juros (Kz)</Label>
                                <Input id={`juros-${d.id}-${index}`} type="number" min="0" step="0.01" value={parcela.valor_juros}
                                  onChange={e => setParcelasCronograma(items => items.map((item, i) => i === index ? { ...item, valor_juros: e.target.value } : item))} />
                              </div>
                              <Button type="button" size="icon" variant="ghost" aria-label={`Remover prestação ${index + 1}`}
                                disabled={parcelasCronograma.length <= 1}
                                onClick={() => setParcelasCronograma(items => items.filter((_, i) => i !== index))}>
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </Button>
                            </fieldset>
                          ))}
                          <div className="flex flex-wrap gap-2">
                            <Button type="button" size="sm" variant="outline" disabled={parcelasCronograma.length >= 600}
                              onClick={() => setParcelasCronograma(items => [...items, { data_vencimento: '', valor_capital: '', valor_juros: '0' }])}>
                              <Plus className="mr-2 h-4 w-4" aria-hidden="true" /> Adicionar prestação
                            </Button>
                            <Button type="button" size="sm" onClick={guardarCronograma} disabled={registarCronograma.isPending}>
                              {registarCronograma.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                              Guardar calendário
                            </Button>
                            <Button type="button" size="sm" variant="ghost" onClick={() => setDesembolsoParaCronograma(null)}>Cancelar</Button>
                          </div>
                        </div>
                      ) : (
                        <Button size="sm" onClick={() => iniciarCronograma(d.id)}>Registar prestações do contrato</Button>
                      )}
                    </div>
                  )}

                  {parcelas.map((parcela: ReembolsoParcela & { pagamentos: ReembolsoPagamento[] }) => (
                    <section key={parcela.id} className="space-y-2 rounded-xl border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold">
                          Prestação {parcela.numero_parcela} · {formatDate(parcela.data_vencimento)}
                        </p>
                        <Badge variant="secondary" className={estadoBadge[parcela.estado] ?? ''}>{parcela.estado.replace(/_/g, ' ')}</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Capital {formatCurrency(Number(parcela.valor_capital))} · Juros {formatCurrency(Number(parcela.valor_juros))} · Total {formatCurrency(Number(parcela.valor_total))}
                      </p>
                      {parcela.pagamentos.map(pagamento => (
                        <div key={pagamento.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/40 p-3">
                          <div>
                            <p className="text-sm font-medium">{formatCurrency(Number(pagamento.valor))} · {pagamento.estado.replace(/_/g, ' ')}</p>
                            <p className="text-xs text-muted-foreground">{new Date(pagamento.submetido_em).toLocaleDateString('pt-AO')}</p>
                            {pagamento.notas_tomador && <p className="mt-1 text-xs">{pagamento.notas_tomador}</p>}
                            {pagamento.notas_financiador && <p className="mt-1 text-xs text-muted-foreground">Nota do financiador: {pagamento.notas_financiador}</p>}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" variant="outline" onClick={() => abrirComprovativoReembolso(pagamento.comprovativo_path)}>
                              <Eye className="mr-2 h-4 w-4" aria-hidden="true" /> Ver comprovativo
                            </Button>
                            {pagamento.estado === 'aguarda_validacao' && (
                                <div className="w-full space-y-2">
                                  <Label htmlFor={`nota-banco-${pagamento.id}`}>Nota para o tomador (obrigatória ao rejeitar)</Label>
                                  <Textarea
                                    id={`nota-banco-${pagamento.id}`}
                                    value={notasReembolso[pagamento.id] ?? ''}
                                    onChange={event => setNotasReembolso(current => ({ ...current, [pagamento.id]: event.target.value }))}
                                    rows={2}
                                  />
                                  <div className="flex flex-wrap gap-2">
                                    <Button size="sm" onClick={() => reverComprovativoReembolso(pagamento.id, 'confirmado')} disabled={validarComprovativo.isPending}>
                                      <CheckCircle2 className="mr-2 h-4 w-4" aria-hidden="true" /> Confirmar
                                    </Button>
                                    <Button size="sm" variant="outline" onClick={() => reverComprovativoReembolso(pagamento.id, 'rejeitado')} disabled={validarComprovativo.isPending}>
                                      <XCircle className="mr-2 h-4 w-4" aria-hidden="true" /> Rejeitar
                                    </Button>
                                  </div>
                                </div>
                              )}
                          </div>
                        </div>
                      ))}
                    </section>
                  ))}
                </article>
              );
            })}
          </TabsContent>

          <TabsContent value="eventos" className="mt-4 space-y-2">
            <p className="rounded-xl border border-warning/30 bg-warning/15 p-4 text-sm text-warning-foreground">
              Estes registos mostram decisões e alterações de estado submetidas na plataforma, não leituras de dossier. Links de leitura com validade e revogação ainda não estão disponíveis nesta versão.
            </p>
            <section className="rounded-2xl border bg-card p-5" aria-labelledby="eventos-giro-titulo">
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
            <div className="rounded-2xl border border-border bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Badge variant="secondary">Novembro 2026</Badge>
                  <h2 className="mt-3 font-display text-lg font-semibold">Relatório mensal da carteira</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Resumo operativo da instituição e estado dos pedidos.</p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => window.print()}>
                    <Printer className="mr-2 h-4 w-4" aria-hidden="true" /> Imprimir
                  </Button>
                  <Button size="sm" onClick={() => {
                    const linhas = [
                      ['Indicador', 'Valor'],
                      ['Pedidos recebidos', String(pedidos.length)],
                      ['Desembolsos registados', String(desembolsos.length)],
                      ['Valor desembolsado', String(totalConcedido)],
                      ['Em curso', String(desembolsos.filter(d => d.estado === 'em_curso' || d.estado === 'pendente').length)],
                    ];
                    const csv = linhas.map(linha => linha.map(valor => `"${valor.replace(/"/g, '""')}"`).join(',')).join('\n');
                    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = 'relatorio-financiador.csv';
                    link.click();
                    URL.revokeObjectURL(url);
                  }}>
                    <Download className="mr-2 h-4 w-4" aria-hidden="true" /> Exportar CSV
                  </Button>
                </div>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ['Pedidos', String(pedidos.length), 'Recebidos no período'],
                  ['A decidir', String(pedidos.filter(p => p.estado === 'pendente').length), 'A aguardar análise'],
                  ['Desembolsos', formatCurrency(totalConcedido), 'Valor registado'],
                  ['Em curso', String(desembolsos.filter(d => d.estado === 'em_curso' || d.estado === 'pendente').length), 'Operações abertas'],
                ].map(([label, valor, detalhe]) => (
                  <div key={label} className="rounded-xl border border-border p-4">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="mt-1 text-xl font-semibold">{valor}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{detalhe}</p>
                  </div>
                ))}
              </div>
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
