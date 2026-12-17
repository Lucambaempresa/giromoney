import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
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
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle,
} from '@/components/ui/sheet';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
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
import {
  Landmark, Gauge, TrendingUp, CheckCircle2, XCircle, HelpCircle,
  Banknote, Activity, CalendarClock, Loader2, FileText, Plus, Trash2, Eye,
  Download, ClipboardList, ScrollText, ListChecks, ChartNoAxesCombined, ArrowRight,
  ShieldCheck, LockKeyhole, TriangleAlert, Printer, Search, ArrowUpDown,
  ChevronLeft, ChevronRight, Clock, AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';

const decisaoSchema = z.object({
  decisao: z.enum(['aprovado', 'mais_info', 'rejeitado']),
  valorAprovado: z.string(),
  prazoMeses: z.string(),
  taxaJuro: z.string(),
  taxaJuroPeriodo: z.enum(['sem_juros', 'mensal', 'anual', 'flat', 'outro']),
  condicoes: z.string().max(1000),
  motivo: z.string().max(1000),
  mensagem: z.string().max(1000),
}).superRefine((dados, contexto) => {
  if (dados.decisao === 'aprovado') {
    const valor = Number(dados.valorAprovado.trim().replace(/\s/g, '').replace(',', '.'));
    const prazo = Number(dados.prazoMeses);
    const taxaTexto = dados.taxaJuro.trim().replace(',', '.');
    const taxa = Number(taxaTexto);
    if (!Number.isFinite(valor) || valor <= 0) {
      contexto.addIssue({ code: 'custom', path: ['valorAprovado'], message: 'Indica um valor válido.' });
    }
    if (!Number.isInteger(prazo) || prazo < 1 || prazo > 600) {
      contexto.addIssue({ code: 'custom', path: ['prazoMeses'], message: 'Indica um prazo entre 1 e 600 meses.' });
    }
    if (!taxaTexto || !Number.isFinite(taxa) || taxa < 0 ||
      (dados.taxaJuroPeriodo === 'sem_juros' && taxa !== 0)) {
      contexto.addIssue({ code: 'custom', path: ['taxaJuro'], message: 'Indica uma taxa compatível com a periodicidade.' });
    }
  }
  if (dados.decisao === 'rejeitado' && !dados.motivo.trim()) {
    contexto.addIssue({ code: 'custom', path: ['motivo'], message: 'O motivo da recusa é obrigatório.' });
  }
  if (dados.decisao === 'mais_info' && !dados.mensagem.trim()) {
    contexto.addIssue({ code: 'custom', path: ['mensagem'], message: 'Indica a informação que precisas da empresa.' });
  }
});

type DecisaoForm = z.infer<typeof decisaoSchema>;
type DecisaoBanco = DecisaoForm['decisao'];
type FiltroPedidos = 'todos' | 'novos' | 'analise' | 'empresa' | 'decididos';
type OrdenacaoPedidos = 'referencia' | 'empresa' | 'nif' | 'valor' | 'estado' | 'data' | 'saft';
const validTabs = ['pedidos', 'politica', 'documentos', 'creditos', 'eventos', 'relatorios'];

interface PerfilPedido {
  user_id: string;
  nome: string;
  nif: string | null;
  instituicao_nome: string | null;
}

interface DocumentoPedido {
  id: string;
  tipo: string;
  file_name: string;
  file_path: string;
  created_at: string;
}

interface FicheiroSaftPedido {
  id: string;
  file_name: string;
  file_path: string | null;
  periodo_label: string | null;
  total_vendas: number;
  num_documentos: number;
  vendas_por_mes: SaftMonth[];
  created_at: string;
}

interface ResumoSaftPedido {
  pedido_id: string;
  vendas_por_mes: unknown;
}

async function carregarPerfisPedidos(userIds: string[]): Promise<PerfilPedido[]> {
  const perfis: PerfilPedido[] = [];
  for (let start = 0; start < userIds.length; start += 100) {
    const ids = userIds.slice(start, start + 100);
    const { data, error } = await supabase
      .from('profiles')
      .select('user_id,nome,nif,instituicao_nome')
      .in('user_id', ids);
    if (error) throw error;
    perfis.push(...(data ?? []));
  }
  return perfis;
}

function parseSaftMonths(value: unknown): SaftMonth[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): SaftMonth[] => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return [];
    const row = item as Record<string, unknown>;
    if (typeof row.mes !== 'string' || typeof row.total !== 'number' || typeof row.documentos !== 'number') return [];
    return [{ mes: row.mes, total: row.total, documentos: row.documentos }];
  });
}

function classificarPedido(estado: string): FiltroPedidos {
  const normalizado = normalizarEstadoPedido(estado);
  if (normalizado === 'submetido' || normalizado === 'pendente') return 'novos';
  if (normalizado === 'em_analise') return 'analise';
  if (normalizado === 'mais_info') return 'empresa';
  if (['aprovado', 'rejeitado', 'em_curso', 'pago'].includes(normalizado)) return 'decididos';
  return 'todos';
}

function etiquetaEstadoPedido(estado: string) {
  const normalizado = normalizarEstadoPedido(estado);
  const etiquetas: Record<string, string> = {
    submetido: 'Novo',
    pendente: 'Novo',
    em_analise: 'Em análise',
    mais_info: 'Aguarda a empresa',
    aprovado: 'Aprovado',
    rejeitado: 'Recusado',
    em_curso: 'Em curso',
    pago: 'Pago',
  };
  return etiquetas[normalizado] ?? estado.replace(/_/g, ' ');
}

function formatarActualizacao(timestamp: number) {
  if (!timestamp) return 'Ainda não actualizado';
  const minutos = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  if (minutos < 1) return 'Actualizado há menos de 1 min';
  return `Actualizado há ${minutos} min`;
}

async function carregarDocumentosPedido(pedidoId: string): Promise<DocumentoPedido[]> {
  const documentos: DocumentoPedido[] = [];
  for (let from = 0; ; from += 100) {
    const { data, error } = await supabase
      .from('documentos_adicionais')
      .select('id,tipo,file_name,file_path,created_at')
      .filter('pedido_id', 'eq', pedidoId)
      .order('created_at', { ascending: false })
      .range(from, from + 99);
    if (error) throw error;
    documentos.push(...(data ?? []));
    if ((data ?? []).length < 100) return documentos;
  }
}

async function carregarSaftPedido(pedidoId: string): Promise<FicheiroSaftPedido[]> {
  const ficheiros: FicheiroSaftPedido[] = [];
  for (let from = 0; ; from += 100) {
    const { data, error } = await supabase
      .from('saft_uploads')
      .select('id,file_name,file_path,periodo_label,total_vendas,num_documentos,vendas_por_mes,created_at')
      .filter('pedido_id', 'eq', pedidoId)
      .eq('estado', 'validado')
      .order('created_at', { ascending: false })
      .range(from, from + 99);
    if (error) throw error;
    ficheiros.push(...(data ?? []).map(ficheiro => ({
      ...ficheiro,
      vendas_por_mes: parseSaftMonths(ficheiro.vendas_por_mes),
    })));
    if ((data ?? []).length < 100) return ficheiros;
  }
}

async function carregarResumoSaftPedidos(pedidoIds: string[]): Promise<ResumoSaftPedido[]> {
  if (!pedidoIds.length) return [];
  const resumos: ResumoSaftPedido[] = [];
  for (let start = 0; start < pedidoIds.length; start += 50) {
    const ids = pedidoIds.slice(start, start + 50);
    for (let from = 0; ; from += 100) {
      const { data, error } = await supabase
        .from('saft_uploads')
        .select('pedido_id,vendas_por_mes')
        .filter('pedido_id', 'in', `(${ids.join(',')})`)
        .eq('estado', 'validado')
        .order('id')
        .range(from, from + 99)
        .overrideTypes<ResumoSaftPedido[], { merge: false }>();
      if (error) throw error;
      resumos.push(...(data ?? []));
      if ((data ?? []).length < 100) break;
    }
  }
  return resumos;
}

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
    titulo: 'Critérios de elegibilidade',
    descricao: 'A configuração de limites, sectores e caminhos de compra ainda não está disponível.',
    icon: ScrollText,
    indisponivel: true,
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
    titulo: 'Resumo operativo',
    descricao: 'Consultar e exportar os registos reais da instituição.',
    icon: ChartNoAxesCombined,
  },
] as const;

const estadoBadge: Record<string, string> = {
  pendente: 'bg-muted text-muted-foreground',
  submetido: 'bg-primary/10 text-primary-ink',
  em_analise: 'bg-warning/15 text-warning-foreground',
  aprovado: 'bg-primary/15 text-primary-ink',
  rejeitado: 'bg-destructive/15 text-destructive',
  mais_info: 'bg-secondary text-secondary-foreground',
  em_curso: 'bg-primary/15 text-primary-ink',
  pago: 'bg-primary/15 text-primary-ink',
  incumprido: 'bg-destructive/15 text-destructive',
};

function normalizarEstadoPedido(estado: string) {
  return estado.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s-]+/g, '_');
}

function melhorMomento(dossier: Record<string, unknown> | null): string {
  const meses = (dossier?.vendas_por_mes as { mes: string; total: number }[] | undefined) ?? [];
  if (!meses.length) return 'Sem histórico de sazonalidade suficiente para recomendar um momento.';
  const pico = meses.reduce((a, b) => (b.total > a.total ? b : a));
  const vale = meses.reduce((a, b) => (b.total < a.total ? b : a));
  return `O pico de vendas observado foi em ${pico.mes} e o mínimo em ${vale.mes}. Usa este histórico como contexto na tua análise; é uma estimativa, não uma recomendação de desembolso.`;
}

export default function PainelBanco() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { role, workspaceRole } = useAuth();
  const {
    data: bancoProprio,
    isLoading: loadingBanco,
    isError: erroBanco,
    refetch: refazerBanco,
  } = useMeuBanco();
  const { data: bancos = [] } = useBancos();
  const [bancoSeleccionadoAdmin, setBancoSeleccionadoAdmin] = useState('');
  const demoEnabled = new URLSearchParams(location.search).get('demo') === '1';
  const isAdminBankPreview = role === 'admin' && workspaceRole === 'banco';
  const banco = isAdminBankPreview
    ? bancos.find(item => item.id === bancoSeleccionadoAdmin) ?? null
    : bancoProprio?.ativo ? bancoProprio : null;
  const {
    data: pedidos = [],
    isLoading,
    isFetching: aActualizarPedidos,
    isError: erroPedidos,
    refetch: refazerPedidos,
    dataUpdatedAt: pedidosActualizadosEm,
  } = usePedidosBanco(banco?.id, true);
  const {
    data: desembolsos = [],
    isError: erroDesembolsos,
    refetch: refazerDesembolsos,
  } = useDesembolsosBanco(banco?.id);
  const {
    data: parcelasReembolso = [],
    isLoading: carregandoReembolsos,
    isError: erroReembolsos,
  } = useReembolsosBanco(desembolsos);
  const {
    data: eventos = [],
    isLoading: carregandoEventos,
    isError: erroEventos,
    refetch: refazerEventos,
  } = useGiroEventos(banco?.id);
  const {
    data: requisitos = [],
    isLoading: carregandoRequisitos,
    isError: erroRequisitos,
    refetch: refazerRequisitos,
  } = useRequisitosBanco(banco?.id, true);
  const decidir = useDecidirPedido();
  const actualizar = useActualizarDesembolso();
  const registarCronograma = useRegistarCronogramaReembolso();
  const validarComprovativo = useValidarComprovativoReembolso();
  const queryClient = useQueryClient();
  const requestedTab = searchParams.get('tab');
  const [separadorActivo, setSeparadorActivo] = useState(
    requestedTab && validTabs.includes(requestedTab) ? requestedTab : 'pedidos',
  );
  const [demoSeparador, setDemoSeparador] = useState('dossier');
  const [seleccionado, setSeleccionado] = useState<PedidoBanco | null>(null);
  const [dialogoDecisao, setDialogoDecisao] = useState<DecisaoBanco | null>(null);
  const formularioDecisao = useForm<DecisaoForm>({
    resolver: zodResolver(decisaoSchema),
    defaultValues: {
      decisao: 'aprovado',
      valorAprovado: '',
      prazoMeses: '',
      taxaJuro: '0',
      taxaJuroPeriodo: 'sem_juros',
      condicoes: '',
      motivo: '',
      mensagem: '',
    },
  });
  const pesquisaInicial = searchParams.get('q') ?? '';
  const [pesquisa, setPesquisa] = useState(pesquisaInicial);
  const estadoFiltroRaw = searchParams.get('estado') ?? 'todos';
  const estadoFiltro: FiltroPedidos = ['todos', 'novos', 'analise', 'empresa', 'decididos'].includes(estadoFiltroRaw)
    ? estadoFiltroRaw as FiltroPedidos
    : 'todos';
  const ordenacaoRaw = searchParams.get('ordenar') ?? 'data';
  const ordenacao: OrdenacaoPedidos = ['referencia', 'empresa', 'nif', 'valor', 'estado', 'data', 'saft'].includes(ordenacaoRaw)
    ? ordenacaoRaw as OrdenacaoPedidos
    : 'data';
  const direccao = searchParams.get('direccao') === 'asc' ? 'asc' : 'desc';
  const paginaPedida = Number(searchParams.get('pagina') ?? '1');
  const paginaPedidos = Number.isInteger(paginaPedida) && paginaPedida > 0 ? paginaPedida : 1;
  const minimoValor = searchParams.get('min') ?? '';
  const maximoValor = searchParams.get('max') ?? '';
  const [novosPedidos, setNovosPedidos] = useState<string[]>([]);
  const pedidosVistos = useRef<Set<string> | null>(null);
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

  const mudarSeparador = (tab: string) => {
    setSeparadorActivo(tab);
    setSearchParams(current => {
      const next = new URLSearchParams(current);
      next.set('tab', tab);
      return next;
    }, { replace: true });
  };
  const actualizarParametrosPedidos = useCallback((alteracoes: Record<string, string | null>) => {
    setSearchParams(current => {
      const next = new URLSearchParams(current);
      Object.entries(alteracoes).forEach(([key, value]) => {
        if (value) next.set(key, value);
        else next.delete(key);
      });
      return next;
    }, { replace: true });
  }, [setSearchParams]);
  useEffect(() => {
    if (requestedTab && validTabs.includes(requestedTab)) setSeparadorActivo(requestedTab);
  }, [requestedTab]);
  const userIdsDosPedidos = useMemo(
    () => [...new Set([
      ...pedidos.map(pedido => pedido.user_id),
      ...eventos.flatMap(evento => [evento.actor_user_id, evento.empresa_user_id].filter((id): id is string => !!id)),
    ])],
    [eventos, pedidos],
  );
  const perfisPedidosQuery = useQuery({
    queryKey: ['perfis_pedidos_banco', banco?.id, userIdsDosPedidos],
    enabled: !!banco && userIdsDosPedidos.length > 0,
    queryFn: () => carregarPerfisPedidos(userIdsDosPedidos),
  });
  const perfilPorUtilizador = useMemo(
    () => new Map((perfisPedidosQuery.data ?? []).map(perfil => [perfil.user_id, perfil])),
    [perfisPedidosQuery.data],
  );
  const idsPedidos = useMemo(() => pedidos.map(pedido => pedido.id), [pedidos]);
  const resumoSaftQuery = useQuery({
    queryKey: ['resumo_saft_pedidos_banco', banco?.id, idsPedidos],
    enabled: !!banco && idsPedidos.length > 0,
    queryFn: () => carregarResumoSaftPedidos(idsPedidos),
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[1] === banco?.id ? previousData : undefined,
  });
  const mesesSaftPorPedido = useMemo(() => {
    const meses = new Map<string, Set<string>>();
    for (const ficheiro of resumoSaftQuery.data ?? []) {
      const doPedido = meses.get(ficheiro.pedido_id) ?? new Set<string>();
      parseSaftMonths(ficheiro.vendas_por_mes).forEach(mes => doPedido.add(mes.mes));
      meses.set(ficheiro.pedido_id, doPedido);
    }
    return meses;
  }, [resumoSaftQuery.data]);
  useEffect(() => {
    pedidosVistos.current = null;
    setNovosPedidos([]);
  }, [banco?.id]);
  useEffect(() => {
    if (!banco || erroPedidos || isLoading) return;
    const ids = new Set(pedidos.map(pedido => pedido.id));
    if (!pedidosVistos.current) {
      pedidosVistos.current = ids;
      return;
    }
    const recebidos = [...ids].filter(id => !pedidosVistos.current?.has(id));
    if (recebidos.length) {
      setNovosPedidos(current => [...new Set([...current, ...recebidos])]);
      toast.info(`${recebidos.length} ${recebidos.length === 1 ? 'novo pedido recebido' : 'novos pedidos recebidos'}.`);
    }
    pedidosVistos.current = ids;
  }, [banco, erroPedidos, isLoading, pedidos, pedidosActualizadosEm]);
  useEffect(() => {
    setPesquisa(pesquisaInicial);
  }, [pesquisaInicial]);
  useEffect(() => {
    if (pesquisa.trim() === (searchParams.get('q') ?? '')) return;
    const timeout = window.setTimeout(() => {
      actualizarParametrosPedidos({ q: pesquisa.trim() || null, pagina: null });
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [actualizarParametrosPedidos, pesquisa, searchParams]);
  useEffect(() => {
    const onListKeyboard = (event: KeyboardEvent) => {
      const target = event.target;
      const isTyping = target instanceof HTMLElement &&
        (target.isContentEditable || target.matches('input, textarea, select, [role="combobox"]'));
      if (isTyping || separadorActivo !== 'pedidos' || dialogoDecisao) return;
      if (event.key === '/') {
        event.preventDefault();
        document.getElementById('pedido-search')?.focus();
        return;
      }
      if (!['j', 'k'].includes(event.key.toLowerCase())) return;
      const rows = Array.from(document.querySelectorAll<HTMLTableRowElement>('[data-pedido-banco-row]'));
      if (!rows.length) return;
      event.preventDefault();
      const index = rows.findIndex(row => row === document.activeElement);
      const step = event.key.toLowerCase() === 'j' ? 1 : -1;
      const next = index < 0 ? (step > 0 ? 0 : rows.length - 1) : Math.max(0, Math.min(rows.length - 1, index + step));
      rows[next].focus();
    };
    window.addEventListener('keydown', onListKeyboard);
    return () => window.removeEventListener('keydown', onListKeyboard);
  }, [dialogoDecisao, separadorActivo]);
  const {
    data: documentosPedido = [],
    isLoading: loadingDocumentos,
    isError: erroDocumentos,
    refetch: refazerDocumentos,
  } = useQuery({
    queryKey: ['documentos_pedido_banco', seleccionado?.id],
    enabled: !!banco && !!seleccionado,
    queryFn: () => carregarDocumentosPedido(seleccionado!.id),
  });
  const {
    data: saftPedido = [],
    isLoading: loadingSaft,
    isError: erroSaft,
    refetch: refazerSaft,
  } = useQuery({
    queryKey: ['saft_pedido_banco', seleccionado?.id],
    enabled: !!banco && !!seleccionado,
    queryFn: () => carregarSaftPedido(seleccionado!.id),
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
  const pesquisaAplicada = (searchParams.get('q') ?? '').trim().toLocaleLowerCase('pt-AO');
  const minimoNumerico = minimoValor !== '' && Number.isFinite(Number(minimoValor)) ? Number(minimoValor) : null;
  const maximoNumerico = maximoValor !== '' && Number.isFinite(Number(maximoValor)) ? Number(maximoValor) : null;
  const pedidosFiltrados = pedidos
    .filter(pedido => !novosPedidos.includes(pedido.id))
    .filter(pedido => {
      const perfil = perfilPorUtilizador.get(pedido.user_id);
      const empresa = perfil?.instituicao_nome || perfil?.nome || '';
      const pesquisaCorresponde = !pesquisaAplicada || [
        pedido.id,
        empresa,
        perfil?.nif ?? '',
      ].some(valor => valor.toLocaleLowerCase('pt-AO').includes(pesquisaAplicada));
      const estadoCorresponde = estadoFiltro === 'todos' || classificarPedido(pedido.estado) === estadoFiltro;
      const valorPedido = Number(pedido.valor_solicitado);
      const minimoCorresponde = minimoNumerico === null || valorPedido >= minimoNumerico;
      const maximoCorresponde = maximoNumerico === null || valorPedido <= maximoNumerico;
      return pesquisaCorresponde && estadoCorresponde && minimoCorresponde && maximoCorresponde;
    });
  const factorOrdenacao = direccao === 'asc' ? 1 : -1;
  const pedidosOrdenados = [...pedidosFiltrados].sort((a, b) => {
    const perfilA = perfilPorUtilizador.get(a.user_id);
    const perfilB = perfilPorUtilizador.get(b.user_id);
    const valorA: string | number = ordenacao === 'referencia' ? a.id
      : ordenacao === 'empresa' ? perfilA?.instituicao_nome || perfilA?.nome || ''
        : ordenacao === 'nif' ? perfilA?.nif || ''
          : ordenacao === 'valor' ? Number(a.valor_solicitado)
            : ordenacao === 'estado' ? etiquetaEstadoPedido(a.estado)
              : ordenacao === 'saft' ? (mesesSaftPorPedido.get(a.id)?.size ?? 0)
                : new Date(a.created_at).getTime();
    const valorB: string | number = ordenacao === 'referencia' ? b.id
      : ordenacao === 'empresa' ? perfilB?.instituicao_nome || perfilB?.nome || ''
        : ordenacao === 'nif' ? perfilB?.nif || ''
          : ordenacao === 'valor' ? Number(b.valor_solicitado)
            : ordenacao === 'estado' ? etiquetaEstadoPedido(b.estado)
              : ordenacao === 'saft' ? (mesesSaftPorPedido.get(b.id)?.size ?? 0)
                : new Date(b.created_at).getTime();
    const comparacao = typeof valorA === 'number' && typeof valorB === 'number'
      ? valorA - valorB
      : String(valorA).localeCompare(String(valorB), 'pt-AO', { sensitivity: 'base' });
    return comparacao === 0 ? a.id.localeCompare(b.id) : comparacao * factorOrdenacao;
  });
  const paginasPedidos = Math.max(1, Math.ceil(pedidosOrdenados.length / 20));
  const paginaActual = Math.min(paginaPedidos, paginasPedidos);
  const pedidosVisiveis = pedidosOrdenados.slice((paginaActual - 1) * 20, paginaActual * 20);
  const carregamentoLista = isLoading ||
    (pedidos.length > 0 && perfisPedidosQuery.isLoading) ||
    (idsPedidos.length > 0 && resumoSaftQuery.isLoading);
  const perfilSeleccionado = seleccionado ? perfilPorUtilizador.get(seleccionado.user_id) : undefined;
  const eventosDoPedido = seleccionado
    ? eventos.filter(evento => evento.pedido_id === seleccionado.id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
    : [];
  const pedidoPodeSerDecidido = seleccionado
    ? ['submetido', 'mais_info'].includes(normalizarEstadoPedido(seleccionado.estado))
    : false;
  const dadosPreviewDecisao = formularioDecisao.watch();
  const valorPreviewDecisao = Number(dadosPreviewDecisao.valorAprovado.trim().replace(/\s/g, '').replace(',', '.'));
  useEffect(() => {
    if (isLoading || erroPedidos) return;
    if (paginaPedidos > paginasPedidos) {
      actualizarParametrosPedidos({ pagina: paginasPedidos > 1 ? String(paginasPedidos) : null });
    }
  }, [actualizarParametrosPedidos, erroPedidos, isLoading, paginaPedidos, paginasPedidos]);

  const precargarPedido = (pedido: PedidoBanco) => {
    void queryClient.prefetchQuery({
      queryKey: ['documentos_pedido_banco', pedido.id],
      queryFn: () => carregarDocumentosPedido(pedido.id),
      staleTime: 30_000,
    });
    void queryClient.prefetchQuery({
      queryKey: ['saft_pedido_banco', pedido.id],
      queryFn: () => carregarSaftPedido(pedido.id),
      staleTime: 30_000,
    });
  };
  const abrirPedido = (pedido: PedidoBanco) => {
    setSeleccionado(pedido);
    precargarPedido(pedido);
  };

  if (loadingBanco) {
    return <MainLayout><div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary-ink" /></div></MainLayout>;
  }

  if (erroBanco) {
    return (
      <MainLayout title="Área do financiador" description="Não foi possível confirmar os dados da instituição.">
        <div className="flex flex-col items-start gap-3 rounded-xl border border-destructive/30 p-6">
          <p className="text-sm text-muted-foreground">Tenta novamente para carregar a associação institucional.</p>
          <Button variant="outline" onClick={() => void refazerBanco()}>Tentar de novo</Button>
        </div>
      </MainLayout>
    );
  }

  if (!banco && !demoEnabled) {
    return (
      <MainLayout title="Área do financiador" description="Acesso institucional da Aptus.">
        <div className="flex flex-col items-start gap-4 rounded-xl border border-border p-8">
          <Landmark className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <div className="space-y-2">
            <h2 className="text-lg font-semibold">A vossa conta ainda não está associada a uma instituição activa</h2>
            <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
              Contacta a Aptus para confirmar o estado do registo institucional. Não há dados de carteira para apresentar nesta conta.
            </p>
          </div>
          <Button asChild>
            <a href="mailto:geral@faktura.ao?subject=Associa%C3%A7%C3%A3o%20da%20institui%C3%A7%C3%A3o">Contactar a Aptus</a>
          </Button>
        </div>
      </MainLayout>
    );
  }

  if (!banco) {
    return (
      <MainLayout>
        <div className="space-y-6">
          <div className="sticky top-16 z-30 border-y border-warning/40 bg-warning px-4 py-3 text-center text-sm font-semibold text-warning-foreground">
            Ambiente de demonstração. Dados fictícios.
          </div>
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

  const abrirDialogoDecisao = (decisao: DecisaoBanco) => {
    if (!seleccionado) return;
    formularioDecisao.reset({
      decisao,
      valorAprovado: String(seleccionado.valor_solicitado),
      prazoMeses: '',
      taxaJuro: '0',
      taxaJuroPeriodo: 'sem_juros',
      condicoes: '',
      motivo: '',
      mensagem: '',
    });
    setDialogoDecisao(decisao);
  };
  const submeterDecisao = formularioDecisao.handleSubmit(dados => {
    if (!seleccionado) return;
    const valorAprovado = Number(dados.valorAprovado.trim().replace(/\s/g, '').replace(',', '.'));
    if (dados.decisao === 'aprovado' && valorAprovado > Number(seleccionado.valor_solicitado)) {
      formularioDecisao.setError('valorAprovado', {
        message: 'O valor aprovado não pode exceder o valor solicitado.',
      });
      return;
    }
    const prazo = Number(dados.prazoMeses);
    const taxa = Number(dados.taxaJuro.trim().replace(',', '.'));
    const observacoes = [
      dados.condicoes.trim() && `Condições: ${dados.condicoes.trim()}`,
      dados.motivo.trim() && `Motivo: ${dados.motivo.trim()}`,
      dados.mensagem.trim() && `Mensagem para a empresa: ${dados.mensagem.trim()}`,
    ].filter(Boolean).join('\n');
    const pedidoAnterior = seleccionado;
    setSeleccionado({ ...pedidoAnterior, estado: dados.decisao, notas_analista: observacoes || null });
    decidir.mutate({
      pedido: pedidoAnterior,
      decisao: dados.decisao,
      observacoes,
      valorAprovado: dados.decisao === 'aprovado' ? valorAprovado : undefined,
      prazoMeses: dados.decisao === 'aprovado' ? prazo : undefined,
      taxaJuro: dados.decisao === 'aprovado' ? taxa : undefined,
      taxaJuroPeriodo: dados.decisao === 'aprovado' ? dados.taxaJuroPeriodo : undefined,
    }, {
      onSuccess: () => {
        setDialogoDecisao(null);
        formularioDecisao.reset();
      },
      onError: () => setSeleccionado(pedidoAnterior),
    });
  });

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
                  onClick={() => mudarSeparador(separador)}
                  disabled={indisponivel}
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
            { icon: Activity, label: 'Pedidos recebidos', valor: erroPedidos ? '—' : String(pedidos.length) },
            { icon: Banknote, label: 'Desembolsos registados', valor: erroDesembolsos ? '—' : formatCurrency(totalConcedido) },
            { icon: CalendarClock, label: 'Em curso', valor: erroDesembolsos ? '—' : String(desembolsos.filter(d => d.estado === 'em_curso' || d.estado === 'pendente').length) },
          ].map(({ icon: I, label, valor: v }) => (
            <div key={label} className="rounded-2xl border border-border bg-card p-5">
              <I className="w-4 h-4 text-primary-ink mb-2" aria-hidden="true" />
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="text-xl font-semibold">{v}</p>
            </div>
          ))}
        </div>
        {(erroPedidos || erroDesembolsos) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 p-4 text-sm">
            <p className="text-muted-foreground">Não foi possível carregar todos os pedidos ou desembolsos. Os indicadores indisponíveis são apresentados como “—”.</p>
            <Button variant="outline" size="sm" onClick={() => void Promise.all([refazerPedidos(), refazerDesembolsos()])}>Tentar de novo</Button>
          </div>
        )}

        <Tabs value={separadorActivo} onValueChange={mudarSeparador}>
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1 sm:w-auto">
            <TabsTrigger value="pedidos">Pedidos recebidos</TabsTrigger>
            <TabsTrigger value="politica">Política</TabsTrigger>
            <TabsTrigger value="documentos">Documentos necessários</TabsTrigger>
            <TabsTrigger value="creditos">Desembolsos registados</TabsTrigger>
            <TabsTrigger value="eventos">Eventos da Aptus</TabsTrigger>
            <TabsTrigger value="relatorios">Relatórios</TabsTrigger>
          </TabsList>

          <TabsContent value="pedidos" className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <Tabs value={estadoFiltro} onValueChange={value => {
                if (['todos', 'novos', 'analise', 'empresa', 'decididos'].includes(value)) {
                  actualizarParametrosPedidos({ estado: value === 'todos' ? null : value, pagina: null });
                }
              }}>
                <TabsList className="h-auto flex-wrap justify-start">
                  {([
                    ['todos', 'Todos', pedidos.length],
                    ['novos', 'Novos', pedidos.filter(pedido => classificarPedido(pedido.estado) === 'novos').length],
                    ['analise', 'Em análise', pedidos.filter(pedido => classificarPedido(pedido.estado) === 'analise').length],
                    ['empresa', 'Aguardam a empresa', pedidos.filter(pedido => classificarPedido(pedido.estado) === 'empresa').length],
                    ['decididos', 'Decididos', pedidos.filter(pedido => classificarPedido(pedido.estado) === 'decididos').length],
                  ] as const).map(([value, label, count]) => (
                    <TabsTrigger key={value} value={value}>
                      {label}<span className="ml-1.5 tabular-nums text-muted-foreground">{count}</span>
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
              <div className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground" aria-live="polite">
                  {formatarActualizacao(pedidosActualizadosEm)}
                </span>
                <Button type="button" variant="outline" size="sm" onClick={() => {
                  void Promise.all([
                    refazerPedidos(),
                    perfisPedidosQuery.refetch(),
                    resumoSaftQuery.refetch(),
                  ]);
                }} disabled={aActualizarPedidos}>
                  {aActualizarPedidos ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Clock className="mr-2 h-4 w-4" aria-hidden="true" />}
                  Actualizar
                </Button>
              </div>
            </div>

            {novosPedidos.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3" role="status">
                <p className="text-sm font-medium">{novosPedidos.length} {novosPedidos.length === 1 ? 'novo pedido' : 'novos pedidos'}.</p>
                <Button size="sm" onClick={() => {
                  setNovosPedidos([]);
                  actualizarParametrosPedidos({ estado: null, q: null, min: null, max: null, pagina: null });
                }}>
                  Ver
                </Button>
              </div>
            )}

            <div className="grid gap-3 md:grid-cols-[minmax(240px,1fr)_180px_180px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="pedido-search"
                  value={pesquisa}
                  onChange={event => setPesquisa(event.target.value)}
                  placeholder="Pesquisar empresa, NIF ou referência"
                  aria-label="Pesquisar por empresa, NIF ou referência"
                  className="pl-9"
                />
              </div>
              <Input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={minimoValor}
                onChange={event => actualizarParametrosPedidos({ min: event.target.value || null, pagina: null })}
                placeholder="Valor mínimo (Kz)"
                aria-label="Valor mínimo em kwanzas"
              />
              <Input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={maximoValor}
                onChange={event => actualizarParametrosPedidos({ max: event.target.value || null, pagina: null })}
                placeholder="Valor máximo (Kz)"
                aria-label="Valor máximo em kwanzas"
              />
            </div>

            {perfisPedidosQuery.isError && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm" role="alert">
                <p>Não foi possível carregar os dados de identificação. Os campos em falta aparecem como “Não disponível”.</p>
                <Button size="sm" variant="outline" onClick={() => void perfisPedidosQuery.refetch()}>Tentar de novo</Button>
              </div>
            )}
            {resumoSaftQuery.isError && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 p-3 text-sm" role="alert">
                <p>Não foi possível carregar os meses SAF-T validados.</p>
                <Button size="sm" variant="outline" onClick={() => void resumoSaftQuery.refetch()}>Tentar de novo</Button>
              </div>
            )}

            {erroPedidos ? (
              <div className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 p-8 text-center" role="alert">
                <AlertCircle className="h-5 w-5 text-destructive" aria-hidden="true" />
                <p className="text-sm text-muted-foreground">Não foi possível carregar os pedidos da instituição.</p>
                <Button variant="outline" onClick={() => void refazerPedidos()}>Tentar de novo</Button>
              </div>
            ) : carregamentoLista ? (
              <div className="overflow-hidden rounded-xl border border-border" role="status" aria-busy="true">
                <div className="space-y-1 p-3">
                  {Array.from({ length: 8 }, (_, index) => (
                    <div key={index} className="grid h-12 grid-cols-7 items-center gap-4 border-b border-border px-2 last:border-0">
                      {Array.from({ length: 7 }, (_, cell) => <div key={cell} className="h-4 rounded bg-muted" />)}
                    </div>
                  ))}
                  <span className="sr-only">A carregar pedidos da instituição</span>
                </div>
              </div>
            ) : pedidos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
                <ClipboardList className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
                <p className="mt-3 font-medium">Ainda não recebeste pedidos.</p>
                <p className="mt-1 text-sm text-muted-foreground">Quando uma empresa partilhar um pedido com a instituição, aparecerá aqui.</p>
              </div>
            ) : pedidosFiltrados.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-6 py-10 text-center">
                <p className="text-sm text-muted-foreground">Não há pedidos para os filtros seleccionados.</p>
                <Button variant="link" onClick={() => actualizarParametrosPedidos({ q: null, estado: null, min: null, max: null, pagina: null })}>
                  Limpar filtros
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[1050px] border-collapse text-sm">
                  <thead className="sticky top-16 z-10 bg-muted/90 text-xs text-muted-foreground backdrop-blur">
                    <tr>
                      {([
                        ['referencia', 'Referência', 'text-left'],
                        ['empresa', 'Empresa', 'text-left'],
                        ['nif', 'NIF', 'text-left'],
                        ['valor', 'Valor pedido', 'text-right'],
                        ['estado', 'Estado', 'text-left'],
                        ['data', 'Data', 'text-left'],
                        ['saft', 'Meses SAF-T validados', 'text-right'],
                      ] as const).map(([key, label, alignment]) => (
                        <th key={key} scope="col" className={`px-4 py-3 ${alignment}`} aria-sort={ordenacao === key ? direccao === 'asc' ? 'ascending' : 'descending' : 'none'}>
                          <button
                            type="button"
                            className={`inline-flex items-center gap-1.5 ${alignment === 'text-right' ? 'ml-auto' : ''}`}
                            onClick={() => actualizarParametrosPedidos({
                              ordenar: key,
                              direccao: ordenacao === key && direccao === 'asc' ? 'desc' : 'asc',
                            })}
                          >
                            {label}<ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {pedidosVisiveis.map(pedido => {
                      const perfil = perfilPorUtilizador.get(pedido.user_id);
                      const mesesValidados = mesesSaftPorPedido.get(pedido.id)?.size;
                      const idCurto = pedido.id.slice(0, 8).toUpperCase();
                      const estadoNormalizado = normalizarEstadoPedido(pedido.estado);
                      return (
                        <tr
                          key={pedido.id}
                          data-pedido-banco-row
                          tabIndex={0}
                          aria-label={`Abrir pedido ${idCurto}`}
                          onClick={() => abrirPedido(pedido)}
                          onKeyDown={event => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              abrirPedido(pedido);
                            }
                          }}
                          onMouseEnter={() => precargarPedido(pedido)}
                          className="cursor-pointer outline-none transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                        >
                          <td className="px-4 py-4 font-mono text-xs" title={pedido.id}>{idCurto}</td>
                          <td className="max-w-[220px] truncate px-4 py-4 font-medium">{perfil?.instituicao_nome || perfil?.nome || 'Não disponível'}</td>
                          <td className="px-4 py-4 font-mono text-xs">{perfil?.nif || 'Não disponível'}</td>
                          <td className="px-4 py-4 text-right font-medium tabular-nums">{formatCurrency(Number(pedido.valor_solicitado))}</td>
                          <td className="px-4 py-4">
                            <Badge variant="outline" className={estadoBadge[estadoNormalizado] ?? 'bg-muted text-foreground'}>
                              {etiquetaEstadoPedido(pedido.estado)}
                            </Badge>
                          </td>
                          <td className="whitespace-nowrap px-4 py-4 text-muted-foreground">
                            <time dateTime={pedido.created_at}>{new Date(pedido.created_at).toLocaleString('pt-AO', {
                              day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
                            })}</time>
                          </td>
                          <td className="px-4 py-4 text-right tabular-nums">
                            {resumoSaftQuery.isError ? 'Não disponível' : mesesValidados ?? 0}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
                  <p className="text-xs text-muted-foreground">
                    {pedidosOrdenados.length === 0 ? '0 pedidos' : `${(paginaActual - 1) * 20 + 1}–${Math.min(paginaActual * 20, pedidosOrdenados.length)} de ${pedidosOrdenados.length} pedidos`}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" disabled={paginaActual <= 1} onClick={() => actualizarParametrosPedidos({ pagina: String(paginaActual - 1) })} aria-label="Página anterior">
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <span className="text-xs tabular-nums">Página {paginaActual} de {paginasPedidos}</span>
                    <Button variant="outline" size="sm" disabled={paginaActual >= paginasPedidos} onClick={() => actualizarParametrosPedidos({ pagina: String(paginaActual + 1) })} aria-label="Página seguinte">
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </TabsContent>

          <Sheet
            open={!!seleccionado}
            onOpenChange={open => {
              if (!open) {
                setSeleccionado(null);
                setDialogoDecisao(null);
              }
            }}
          >
            <SheetContent className="flex h-full w-full max-w-[820px] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
              {seleccionado && (
                <>
                  <SheetHeader className="border-b border-border px-6 py-5 pr-14">
                    <div className="flex flex-wrap items-center gap-3">
                      <SheetTitle className="text-xl">{perfilSeleccionado?.instituicao_nome || perfilSeleccionado?.nome || 'Empresa não disponível'}</SheetTitle>
                      <Badge variant="outline" className={estadoBadge[normalizarEstadoPedido(seleccionado.estado)] ?? 'bg-muted text-foreground'}>
                        {etiquetaEstadoPedido(seleccionado.estado)}
                      </Badge>
                    </div>
                    <SheetDescription className="font-mono text-xs" title={seleccionado.id}>
                      Pedido {seleccionado.id}
                    </SheetDescription>
                  </SheetHeader>

                  <div className="flex-1 space-y-6 overflow-y-auto p-6 pb-32">
                    <section aria-labelledby="pedido-resumo-title" className="space-y-4">
                      <h3 id="pedido-resumo-title" className="text-sm font-semibold">Resumo do pedido</h3>
                      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                        <div>
                          <dt className="text-xs text-muted-foreground">Empresa</dt>
                          <dd className="mt-1 font-medium">{perfilSeleccionado?.instituicao_nome || perfilSeleccionado?.nome || 'Não disponível'}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">NIF</dt>
                          <dd className="mt-1 font-mono text-sm">{perfilSeleccionado?.nif || 'Não disponível'}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Valor solicitado</dt>
                          <dd className="mt-1 font-semibold tabular-nums">{formatCurrency(Number(seleccionado.valor_solicitado))}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Finalidade</dt>
                          <dd className="mt-1">{seleccionado.finalidade || 'Não disponível'}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Submetido</dt>
                          <dd className="mt-1">
                            <time dateTime={seleccionado.created_at}>{new Date(seleccionado.created_at).toLocaleString('pt-AO', {
                              day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
                            })}</time>
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Consentimento de partilha</dt>
                          <dd className="mt-1">
                            {isAdminBankPreview
                              ? 'Não disponível na pré-visualização administrativa'
                              : 'Activo: a política de acesso autorizou a consulta deste pedido'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Estimativa Aptus</dt>
                          <dd className="mt-1 tabular-nums">{seleccionado.score_no_pedido ?? 'Não disponível'}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Meses SAF-T validados</dt>
                          <dd className="mt-1 tabular-nums">
                            {resumoSaftQuery.isError
                              ? 'Não disponível'
                              : mesesSaftPorPedido.get(seleccionado.id)?.size ?? 0}
                          </dd>
                        </div>
                      </dl>
                      <p className="rounded-lg bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
                        A estimativa Aptus é informativa; não constitui decisão de crédito nem avaliação fiscal. A decisão é sempre da instituição financiadora.
                      </p>
                    </section>

                    <section aria-labelledby="pedido-documentos-title" className="space-y-3">
                      <div>
                        <h3 id="pedido-documentos-title" className="text-sm font-semibold">Documentos partilhados</h3>
                        <p className="text-xs text-muted-foreground">Ficheiros associados a este pedido e autorizados para consulta.</p>
                      </div>
                      {loadingDocumentos ? (
                        <div className="space-y-2" role="status" aria-busy="true">
                          {[1, 2, 3].map(item => <div key={item} className="h-14 animate-pulse rounded-lg bg-muted" />)}
                          <span className="sr-only">A carregar documentos partilhados</span>
                        </div>
                      ) : erroDocumentos ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 p-3 text-sm" role="alert">
                          <span>Não foi possível carregar os documentos deste pedido.</span>
                          <Button size="sm" variant="outline" onClick={() => void refazerDocumentos()}>Tentar de novo</Button>
                        </div>
                      ) : documentosPedido.length === 0 ? (
                        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Não há documentos partilhados neste pedido.</p>
                      ) : (
                        <ul className="divide-y divide-border rounded-lg border border-border">
                          {documentosPedido.map(documento => (
                            <li key={documento.id} className="flex items-center justify-between gap-4 px-4 py-3">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium">{documento.file_name}</p>
                                <p className="text-xs text-muted-foreground">
                                  {documento.tipo.replace(/_/g, ' ')} · {new Date(documento.created_at).toLocaleDateString('pt-AO')}
                                </p>
                              </div>
                              <Button size="sm" variant="outline" onClick={() => void abrirDocumentoPedido(documento.file_path, documento.file_name)}>
                                <Download className="mr-2 h-4 w-4" aria-hidden="true" />Abrir
                              </Button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <section aria-labelledby="pedido-saft-title" className="space-y-3">
                      <div>
                        <h3 id="pedido-saft-title" className="text-sm font-semibold">SAF-T validado e partilhado</h3>
                        <p className="text-xs text-muted-foreground">Apenas ficheiros validados e associados a este pedido.</p>
                      </div>
                      {loadingSaft ? (
                        <div className="space-y-2" role="status" aria-busy="true">
                          {[1, 2].map(item => <div key={item} className="h-14 animate-pulse rounded-lg bg-muted" />)}
                          <span className="sr-only">A carregar SAF-T partilhado</span>
                        </div>
                      ) : erroSaft ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 p-3 text-sm" role="alert">
                          <span>Não foi possível carregar o SAF-T partilhado.</span>
                          <Button size="sm" variant="outline" onClick={() => void refazerSaft()}>Tentar de novo</Button>
                        </div>
                      ) : saftPedido.length === 0 ? (
                        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Não há SAF-T validado partilhado neste pedido.</p>
                      ) : (
                        <>
                          {scoreDoDossier && (
                            <div className="grid grid-cols-2 gap-3 rounded-lg bg-muted/40 p-4 sm:grid-cols-4">
                              <div><p className="text-xs text-muted-foreground">Estimativa Aptus</p><p className="font-semibold tabular-nums">{scoreDoDossier.score} / 1000</p></div>
                              <div><p className="text-xs text-muted-foreground">Classe</p><p className="font-semibold">{scoreDoDossier.classe}</p></div>
                              <div><p className="text-xs text-muted-foreground">Média mensal</p><p className="font-semibold tabular-nums">{formatCurrency(scoreDoDossier.mediaMensal)}</p></div>
                              <div><p className="text-xs text-muted-foreground">Meses analisados</p><p className="font-semibold tabular-nums">{scoreDoDossier.mesesAnalisados}</p></div>
                            </div>
                          )}
                          <ul className="divide-y divide-border rounded-lg border border-border">
                            {saftPedido.map(ficheiro => (
                              <li key={ficheiro.id} className="flex items-center justify-between gap-4 px-4 py-3">
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium">{ficheiro.file_name}</p>
                                  <p className="text-xs text-muted-foreground">
                                    {ficheiro.periodo_label || 'Período não disponível'} · {ficheiro.num_documentos} documentos · {formatCurrency(Number(ficheiro.total_vendas))}
                                  </p>
                                </div>
                                <Button size="sm" variant="outline" disabled={!ficheiro.file_path} onClick={() => ficheiro.file_path && void abrirSaftPedido(ficheiro.file_path, ficheiro.file_name)}>
                                  <Download className="mr-2 h-4 w-4" aria-hidden="true" />Abrir
                                </Button>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                    </section>

                    <section aria-labelledby="pedido-historico-title" className="space-y-3">
                      <div>
                        <h3 id="pedido-historico-title" className="text-sm font-semibold">Histórico do pedido</h3>
                        <p className="text-xs text-muted-foreground">Eventos registados na Aptus para este pedido.</p>
                      </div>
                      {erroEventos ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 p-3 text-sm" role="alert">
                          <span>Não foi possível carregar o histórico.</span>
                          <Button size="sm" variant="outline" onClick={() => void refazerEventos()}>Tentar de novo</Button>
                        </div>
                      ) : carregandoEventos ? (
                        <div className="space-y-2" role="status" aria-busy="true">
                          {[1, 2].map(item => <div key={item} className="h-12 animate-pulse rounded-lg bg-muted" />)}
                          <span className="sr-only">A carregar histórico</span>
                        </div>
                      ) : eventosDoPedido.length === 0 ? (
                        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Não há eventos registados para este pedido.</p>
                      ) : (
                        <ol className="space-y-0 border-l border-border pl-5">
                          {eventosDoPedido.map(evento => {
                            const actor = evento.actor_user_id || evento.empresa_user_id;
                            return (
                              <li key={evento.id} className="relative border-b border-border pb-4 pt-1 last:border-0">
                                <span className="absolute -left-[25px] top-2 h-2.5 w-2.5 rounded-full border-2 border-background bg-primary" aria-hidden="true" />
                                <p className="text-sm font-medium">{evento.tipo.replace(/_/g, ' ')}</p>
                                <time dateTime={evento.created_at} className="text-xs text-muted-foreground">
                                  {new Date(evento.created_at).toLocaleString('pt-AO', {
                                    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
                                  })}
                                </time>
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {actor
                                    ? perfilPorUtilizador.get(actor)?.nome || `Utilizador ${actor.slice(0, 8)}`
                                    : 'Actor não disponível'}
                                </p>
                              </li>
                            );
                          })}
                        </ol>
                      )}
                    </section>
                  </div>

                  <SheetFooter className="absolute inset-x-0 bottom-0 border-t border-border bg-background px-6 py-4">
                    {pedidoPodeSerDecidido ? (
                      <div className="grid w-full gap-2 sm:grid-cols-3">
                        <Button type="button" onClick={() => abrirDialogoDecisao('aprovado')} disabled={decidir.isPending}>
                          <CheckCircle2 className="mr-2 h-4 w-4" aria-hidden="true" />Aprovar
                        </Button>
                        <Button type="button" variant="secondary" onClick={() => abrirDialogoDecisao('mais_info')} disabled={decidir.isPending}>
                          <HelpCircle className="mr-2 h-4 w-4" aria-hidden="true" />Pedir mais informação
                        </Button>
                        <Button type="button" variant="outline" onClick={() => abrirDialogoDecisao('rejeitado')} disabled={decidir.isPending}>
                          <XCircle className="mr-2 h-4 w-4" aria-hidden="true" />Recusar
                        </Button>
                      </div>
                    ) : (
                      <p className="w-full text-center text-sm text-muted-foreground">
                        As decisões não estão disponíveis para este estado do pedido.
                      </p>
                    )}
                  </SheetFooter>
                </>
              )}
            </SheetContent>
          </Sheet>

          <Dialog open={!!dialogoDecisao} onOpenChange={open => { if (!open) setDialogoDecisao(null); }}>
            <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
              <DialogHeader>
                <DialogTitle>
                  {dialogoDecisao === 'aprovado' ? 'Aprovar pedido'
                    : dialogoDecisao === 'mais_info' ? 'Pedir mais informação'
                      : 'Recusar pedido'}
                </DialogTitle>
              </DialogHeader>
              <form className="space-y-5" onSubmit={submeterDecisao}>
                <input type="hidden" {...formularioDecisao.register('decisao')} />
                {dialogoDecisao === 'aprovado' && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="decisao-valor">Valor aprovado (Kz)</Label>
                      <Input id="decisao-valor" inputMode="decimal" {...formularioDecisao.register('valorAprovado')} aria-invalid={!!formularioDecisao.formState.errors.valorAprovado} />
                      {formularioDecisao.formState.errors.valorAprovado && <p className="text-xs text-destructive">{formularioDecisao.formState.errors.valorAprovado.message}</p>}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="space-y-2">
                        <Label htmlFor="decisao-prazo">Prazo (meses)</Label>
                        <Input id="decisao-prazo" type="number" min="1" max="600" {...formularioDecisao.register('prazoMeses')} aria-invalid={!!formularioDecisao.formState.errors.prazoMeses} />
                        {formularioDecisao.formState.errors.prazoMeses && <p className="text-xs text-destructive">{formularioDecisao.formState.errors.prazoMeses.message}</p>}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="decisao-taxa">Taxa (%)</Label>
                        <Input id="decisao-taxa" type="number" min="0" step="0.01" {...formularioDecisao.register('taxaJuro')} aria-invalid={!!formularioDecisao.formState.errors.taxaJuro} />
                        {formularioDecisao.formState.errors.taxaJuro && <p className="text-xs text-destructive">{formularioDecisao.formState.errors.taxaJuro.message}</p>}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="decisao-periodicidade">Periodicidade</Label>
                        <Controller
                          control={formularioDecisao.control}
                          name="taxaJuroPeriodo"
                          render={({ field }) => (
                            <Select value={field.value} onValueChange={field.onChange}>
                              <SelectTrigger id="decisao-periodicidade"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="sem_juros">Sem juros</SelectItem>
                                <SelectItem value="mensal">Mensal</SelectItem>
                                <SelectItem value="anual">Anual</SelectItem>
                                <SelectItem value="flat">Flat</SelectItem>
                                <SelectItem value="outro">Outra</SelectItem>
                              </SelectContent>
                            </Select>
                          )}
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="decisao-condicoes">Condições contratuais</Label>
                      <Textarea id="decisao-condicoes" rows={3} {...formularioDecisao.register('condicoes')} />
                    </div>
                  </>
                )}
                {dialogoDecisao === 'rejeitado' && (
                  <div className="space-y-2">
                    <Label htmlFor="decisao-motivo">Motivo da recusa</Label>
                    <Textarea id="decisao-motivo" rows={3} {...formularioDecisao.register('motivo')} aria-invalid={!!formularioDecisao.formState.errors.motivo} />
                    {formularioDecisao.formState.errors.motivo && <p className="text-xs text-destructive">{formularioDecisao.formState.errors.motivo.message}</p>}
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="decisao-mensagem">Mensagem para a empresa</Label>
                  <Textarea id="decisao-mensagem" rows={3} required={dialogoDecisao === 'mais_info'} {...formularioDecisao.register('mensagem')} aria-invalid={!!formularioDecisao.formState.errors.mensagem} />
                  {formularioDecisao.formState.errors.mensagem && <p className="text-xs text-destructive">{formularioDecisao.formState.errors.mensagem.message}</p>}
                  <p className="text-xs text-muted-foreground">A mensagem fica registada nas observações da decisão; não confirma um envio por email.</p>
                </div>
                <div className="rounded-lg border border-border bg-muted/30 p-4" aria-live="polite">
                  <p className="text-sm font-semibold">Resumo antes de confirmar</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {dialogoDecisao === 'aprovado'
                      ? `Aprovação proposta: ${Number.isFinite(valorPreviewDecisao) && valorPreviewDecisao > 0 ? formatCurrency(valorPreviewDecisao) : 'valor não disponível'}; prazo ${dadosPreviewDecisao.prazoMeses || 'não indicado'} meses; taxa ${dadosPreviewDecisao.taxaJuro || 'não indicada'}% (${dadosPreviewDecisao.taxaJuroPeriodo}).`
                      : dialogoDecisao === 'mais_info'
                        ? 'O pedido ficará a aguardar informação adicional da empresa.'
                        : 'O pedido será recusado com o motivo indicado.'}
                  </p>
                  {dadosPreviewDecisao.condicoes.trim() && <p className="mt-2 text-sm text-muted-foreground">Condições: {dadosPreviewDecisao.condicoes}</p>}
                  {dadosPreviewDecisao.motivo.trim() && <p className="mt-2 text-sm text-muted-foreground">Motivo: {dadosPreviewDecisao.motivo}</p>}
                  {dadosPreviewDecisao.mensagem.trim() && <p className="mt-2 text-sm text-muted-foreground">Mensagem para a empresa: {dadosPreviewDecisao.mensagem}</p>}
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setDialogoDecisao(null)}>Cancelar</Button>
                  <Button type="submit" disabled={decidir.isPending}>
                    {decidir.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Confirmar decisão
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          <TabsContent value="politica" className="mt-4 space-y-4">
            <p className="rounded-xl border border-warning/30 bg-warning/15 p-4 text-sm text-warning-foreground">
              A plataforma ainda não guarda critérios numéricos de elegibilidade, limites por sector ou políticas por caminho de compra. Esta configuração depende de uma implementação backend.
            </p>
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
              {erroRequisitos ? (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 p-6 text-center">
                  <p className="text-sm text-muted-foreground">Não foi possível carregar os documentos necessários configurados.</p>
                  <Button variant="outline" onClick={() => void refazerRequisitos()}>Tentar de novo</Button>
                </div>
              ) : carregandoRequisitos ? (
                <div className="space-y-2" role="status" aria-busy="true">
                  {[1, 2, 3].map(item => <div key={item} className="h-16 animate-pulse rounded-xl bg-muted" />)}
                  <span className="sr-only">A carregar documentos necessários</span>
                </div>
              ) : requisitos.length === 0 ? (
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
            {erroDesembolsos && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 p-4">
                <p className="text-sm text-muted-foreground">Não foi possível carregar os desembolsos registados.</p>
                <Button variant="outline" size="sm" onClick={() => void refazerDesembolsos()}>Tentar de novo</Button>
              </div>
            )}
            {erroReembolsos && (
              <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                Não foi possível carregar os calendários de reembolso. Actualiza a página antes de fazer alterações.
              </p>
            )}
            {erroDesembolsos ? null : desembolsos.length === 0 ? (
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
              {erroEventos ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 p-4">
                  <p className="text-sm text-muted-foreground">Não foi possível carregar os eventos da instituição.</p>
                  <Button variant="outline" size="sm" onClick={() => void refazerEventos()}>Tentar de novo</Button>
                </div>
              ) : carregandoEventos ? (
                <div className="mt-4 space-y-2" role="status" aria-busy="true">
                  {[1, 2, 3].map(item => <div key={item} className="h-12 animate-pulse rounded-lg bg-muted" />)}
                  <span className="sr-only">A carregar eventos da instituição</span>
                </div>
              ) : eventos.length === 0 ? (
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
                  <h2 className="font-display text-lg font-semibold">Resumo operativo da carteira</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Indicadores acumulados a partir dos registos reais; não representa um relatório mensal fechado.</p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => window.print()}>
                    <Printer className="mr-2 h-4 w-4" aria-hidden="true" /> Imprimir
                  </Button>
                  <Button size="sm" disabled={erroPedidos || erroDesembolsos} onClick={() => {
                    const linhas = [
                      ['Indicador', 'Valor'],
                      ['Pedidos recebidos', erroPedidos ? 'Indisponível' : String(pedidos.length)],
                      ['Desembolsos registados', erroDesembolsos ? 'Indisponível' : String(desembolsos.length)],
                      ['Valor desembolsado', erroDesembolsos ? 'Indisponível' : String(totalConcedido)],
                      ['Em curso', erroDesembolsos ? 'Indisponível' : String(desembolsos.filter(d => d.estado === 'em_curso' || d.estado === 'pendente').length)],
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
                  ['Pedidos', erroPedidos ? '—' : String(pedidos.length), 'Total registado'],
                  ['A decidir', erroPedidos ? '—' : String(pedidos.filter(p => p.estado === 'pendente').length), 'A aguardar análise'],
                  ['Desembolsos', erroDesembolsos ? '—' : formatCurrency(totalConcedido), 'Valor registado'],
                  ['Em curso', erroDesembolsos ? '—' : String(desembolsos.filter(d => d.estado === 'em_curso' || d.estado === 'pendente').length), 'Operações abertas'],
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
