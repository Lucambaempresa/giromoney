import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { MainLayout } from '@/components/layout/MainLayout';
import { ConversaPedido } from '@/components/credito/ConversaPedido';
import { DocumentosInstituicao } from '@/components/financiador/DocumentosInstituicao';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { supabase } from '@/integrations/supabase/client';
import {
  useDecidirPedido,
  useDesembolsosBanco,
  useGiroEventos,
  useMeuBanco,
  usePedidosBanco,
  useReembolsosBanco,
  useRequisitosBanco,
  type PedidoBanco,
} from '@/hooks/useBanco';
import { formatCurrency } from '@/lib/format';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import {
  Activity, AlertCircle, ArrowLeft, ArrowRight, Banknote, CalendarClock, CheckCircle2,
  ClipboardList, Download, FileText, Landmark, Loader2, RefreshCw, Search, ShieldCheck,
  Users, Wallet,
} from 'lucide-react';
import { toast } from 'sonner';

type DocumentoPedido = { id: string; tipo: string; file_name: string; file_path: string; created_at: string };
type FicheiroSaft = {
  id: string;
  file_name: string;
  file_path: string | null;
  periodo_label: string | null;
  total_vendas: number;
  num_documentos: number;
  created_at: string;
};

const stateLabel: Record<string, string> = {
  pendente: 'Novo',
  em_analise: 'Em análise',
  mais_info: 'Aguarda a empresa',
  aprovado: 'Aprovado',
  rejeitado: 'Recusado',
  em_curso: 'Em curso',
  pago: 'Pago',
  incumprido: 'Incumprido',
};

function normalizarEstado(estado: string) {
  return estado.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

function PedidoBadge({ estado }: { estado: string }) {
  const normalizado = normalizarEstado(estado);
  const tone = ['aprovado', 'pago', 'em_curso'].includes(normalizado)
    ? 'bg-primary/15 text-primary-ink'
    : ['rejeitado', 'incumprido'].includes(normalizado)
      ? 'bg-destructive/10 text-destructive'
      : 'bg-muted text-foreground';
  return <Badge variant="outline" className={tone}>{stateLabel[normalizado] ?? estado.replace(/_/g, ' ')}</Badge>;
}

function ErrorState({ onRetry, message = 'Não foi possível carregar estes dados.' }: { onRetry: () => void; message?: string }) {
  return (
    <Card className="border-destructive/30">
      <CardContent className="flex flex-col items-start gap-3 p-6 sm:flex-row sm:items-center">
        <AlertCircle className="h-5 w-5 shrink-0 text-destructive" aria-hidden="true" />
        <p className="flex-1 text-sm text-muted-foreground">{message}</p>
        <Button type="button" variant="outline" onClick={onRetry}>Tentar de novo</Button>
      </CardContent>
    </Card>
  );
}

function formatarData(value: string) {
  return new Date(value).toLocaleString('pt-AO', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export default function FinanciadorPortal() {
  const location = useLocation();
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const route = location.pathname;
  const bankQuery = useMeuBanco();
  const bancoAssociado = bankQuery.data ?? null;
  const banco = bankQuery.data?.ativo ? bankQuery.data : null;
  const acessoDocumentacao = route === '/financiador/configuracoes' && !!bancoAssociado;
  const pedidosQuery = usePedidosBanco(banco?.id, true);
  const desembolsosQuery = useDesembolsosBanco(banco?.id);
  const pedidos = useMemo(() => pedidosQuery.data ?? [], [pedidosQuery.data]);
  const pedidosPorSemana = useMemo(() => {
    const semanaActual = new Date();
    semanaActual.setHours(0, 0, 0, 0);
    semanaActual.setDate(semanaActual.getDate() - ((semanaActual.getDay() + 6) % 7));
    return Array.from({ length: 8 }, (_, index) => {
      const inicio = new Date(semanaActual);
      inicio.setDate(inicio.getDate() - (7 - index) * 7);
      const fim = new Date(inicio);
      fim.setDate(fim.getDate() + 7);
      return {
        semana: inicio.toLocaleDateString('pt-AO', { day: '2-digit', month: 'short' }),
        pedidos: pedidos.filter(pedido => {
          const submetidoEm = new Date(pedido.created_at);
          return submetidoEm >= inicio && submetidoEm < fim;
        }).length,
      };
    });
  }, [pedidos]);
  const [novosPedidosEmEspera, setNovosPedidosEmEspera] = useState<string[]>([]);
  const pedidosJaVistos = useRef<Set<string> | null>(null);
  const desembolsos = desembolsosQuery.data ?? [];
  const reembolsosQuery = useReembolsosBanco(desembolsos);
  const eventosQuery = useGiroEventos(banco?.id);
  const requisitosQuery = useRequisitosBanco(banco?.id);
  const decidirPedido = useDecidirPedido();

  const pesquisa = searchParams.get('q') ?? '';
  const filtro = searchParams.get('estado') ?? 'todos';
  const requestedPage = Number(searchParams.get('pagina') ?? 0);
  const pagina = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 0;
  const [decisao, setDecisao] = useState<'aprovado' | 'mais_info' | 'rejeitado' | null>(null);
  const [observacoes, setObservacoes] = useState('');
  const [valorAprovado, setValorAprovado] = useState('');
  const [prazoMeses, setPrazoMeses] = useState('');
  const [taxaJuro, setTaxaJuro] = useState('0');
  const [taxaJuroPeriodo, setTaxaJuroPeriodo] = useState('sem_juros');
  const pageSize = 20;

  useEffect(() => {
    if (!pedidosQuery.data) return;
    const idsActualizados = new Set(pedidosQuery.data.map(pedido => pedido.id));
    if (!pedidosJaVistos.current) {
      pedidosJaVistos.current = idsActualizados;
      return;
    }
    const novos = [...idsActualizados].filter(pedidoId => !pedidosJaVistos.current?.has(pedidoId));
    if (novos.length) {
      setNovosPedidosEmEspera(current => [...new Set([...current, ...novos])]);
    }
    pedidosJaVistos.current = idsActualizados;
  }, [pedidosQuery.data, pedidosQuery.dataUpdatedAt]);

  useEffect(() => {
    setDecisao(null);
    setObservacoes('');
    setValorAprovado('');
    setPrazoMeses('');
    setTaxaJuro('0');
    setTaxaJuroPeriodo('sem_juros');
  }, [id]);

  useEffect(() => {
    const handleListKeys = (event: KeyboardEvent) => {
      const target = event.target;
      const isTyping = target instanceof HTMLElement &&
        (target.isContentEditable || target.matches('input, textarea, select, [role="combobox"]'));
      if (isTyping) return;

      if (event.key === 'Escape' && location.pathname.startsWith('/financiador/pedidos/')) {
        event.preventDefault();
        navigate('/financiador/pedidos');
        return;
      }

      if (location.pathname !== '/financiador/pedidos' || !['j', 'k'].includes(event.key.toLowerCase())) return;
      const rows = Array.from(document.querySelectorAll<HTMLTableRowElement>('[data-pedido-row]'));
      if (!rows.length) return;
      event.preventDefault();
      const currentIndex = rows.findIndex(row => row === document.activeElement);
      const direction = event.key.toLowerCase() === 'j' ? 1 : -1;
      const nextIndex = currentIndex < 0
        ? (direction > 0 ? 0 : rows.length - 1)
        : Math.max(0, Math.min(rows.length - 1, currentIndex + direction));
      rows[nextIndex].focus();
      rows[nextIndex].scrollIntoView({ block: 'nearest' });
    };
    window.addEventListener('keydown', handleListKeys);
    return () => window.removeEventListener('keydown', handleListKeys);
  }, [location.pathname, navigate]);

  const updateListParams = (updates: Record<string, string | null>) => {
    setSearchParams(current => {
      const next = new URLSearchParams(current);
      Object.entries(updates).forEach(([key, value]) => {
        if (value) next.set(key, value);
        else next.delete(key);
      });
      return next;
    }, { replace: true });
  };

  const pedidoSelecionado = useMemo(
    () => pedidos.find(pedido => pedido.id === id) ?? null,
    [pedidos, id],
  );
  const userIds = useMemo(() => [...new Set(pedidos.map(pedido => pedido.user_id))], [pedidos]);
  const reembolsosEmIncumprimento = desembolsos.length === 0
    ? 0
    : reembolsosQuery.data?.filter(parcela => parcela.estado === 'incumprido').length;
  const perfisQuery = useQuery({
    queryKey: ['perfis_pedidos_financiador', userIds],
    enabled: userIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('user_id,nome,nif,instituicao_nome')
        .in('user_id', userIds);
      if (error) throw error;
      return data ?? [];
    },
  });
  const perfilPorUtilizador = useMemo(
    () => new Map((perfisQuery.data ?? []).map(perfil => [perfil.user_id, perfil])),
    [perfisQuery.data],
  );

  const documentosQuery = useQuery({
    queryKey: ['documentos_pedido_financiador', pedidoSelecionado?.id],
    enabled: !!banco && !!pedidoSelecionado,
    queryFn: async (): Promise<DocumentoPedido[]> => {
      const { data, error } = await supabase
        .from('documentos_adicionais')
        .select('id,tipo,file_name,file_path,created_at')
        .filter('pedido_id', 'eq', pedidoSelecionado!.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const saftQuery = useQuery({
    queryKey: ['saft_pedido_financiador', pedidoSelecionado?.id],
    enabled: !!banco && !!pedidoSelecionado,
    queryFn: async (): Promise<FicheiroSaft[]> => {
      const { data, error } = await supabase
        .from('saft_uploads')
        .select('id,file_name,file_path,periodo_label,total_vendas,num_documentos,created_at')
        .filter('pedido_id', 'eq', pedidoSelecionado!.id)
        .eq('estado', 'validado')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const isDetail = route.startsWith('/financiador/pedidos/') && !!id;
  const pageMeta = route === '/financiador/pedidos'
    ? { title: 'Pedidos', description: 'Consulta os pedidos partilhados com a vossa instituição e regista decisões.' }
    : route === '/financiador/carteira' || route === '/financiador/desembolsos'
      ? { title: 'Carteira', description: 'Desembolsos e cronogramas de reembolso registados na Aptus.' }
      : route === '/financiador/cobranca'
        ? { title: 'Reembolsos', description: 'Acompanha as prestações e os comprovativos submetidos.' }
        : route === '/financiador/configuracoes'
          ? { title: 'Critérios da instituição', description: 'Documentos necessários configurados para os pedidos.' }
          : route === '/financiador/equipa'
            ? { title: 'Equipa', description: 'Gestão dos acessos de colaboradores da instituição.' }
            : route === '/financiador/reconciliacao'
              ? { title: 'Reconciliação', description: 'Reconciliação de extratos e operações.' }
              : isDetail
                ? { title: 'Análise do pedido', description: 'Consulta a informação partilhada e regista a decisão da instituição.' }
                : { title: 'Visão geral', description: 'Indicadores reais dos pedidos e operações da vossa instituição.' };

  const refetchAll = () => {
    void Promise.all([
      bankQuery.refetch(),
      pedidosQuery.refetch(),
      desembolsosQuery.refetch(),
      reembolsosQuery.refetch(),
    ]);
  };

  if (bankQuery.isLoading) {
    return (
      <MainLayout title="Área do financiador" description="A carregar os dados da instituição." maxWidth="full">
        <div className="space-y-4" role="status" aria-busy="true">
          <div className="h-10 w-64 animate-pulse rounded-lg bg-muted" />
          <div className="grid gap-4 md:grid-cols-3">
            {[1, 2, 3].map(item => <div key={item} className="h-28 animate-pulse rounded-xl bg-muted" />)}
          </div>
          <div className="h-72 animate-pulse rounded-xl bg-muted" />
          <span className="sr-only">A carregar os dados da instituição</span>
        </div>
      </MainLayout>
    );
  }

  if (bankQuery.isError) {
    return (
      <MainLayout title="Área do financiador" description="Não foi possível confirmar os dados da instituição." maxWidth="full">
        <ErrorState onRetry={() => void bankQuery.refetch()} />
      </MainLayout>
    );
  }

  if (!banco && !acessoDocumentacao) {
    return (
      <MainLayout title="Área do financiador" description="Acesso institucional da Aptus." maxWidth="full">
        <Card>
          <CardContent className="flex flex-col items-start gap-4 p-8">
            <Landmark className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <div className="space-y-2">
              <h2 className="text-lg font-semibold">A vossa conta ainda não está associada a uma instituição activa</h2>
              <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
                Contacta a Aptus para confirmar o estado do registo institucional. Não há dados de carteira para apresentar nesta conta.
              </p>
            </div>
            <Button asChild>
              <a href="mailto:geral@faktura.ao?subject=Associa%C3%A7%C3%A3o%20da%20institui%C3%A7%C3%A3o">
                Contactar a Aptus
              </a>
            </Button>
          </CardContent>
        </Card>
      </MainLayout>
    );
  }

  const carregamentoOperacoes = pedidosQuery.isLoading || desembolsosQuery.isLoading;
  const erroOperacoes = pedidosQuery.isError || desembolsosQuery.isError;
  const totalDesembolsado = desembolsos.reduce((total, item) => total + Number(item.valor || 0), 0);
  const pedidosParaVistas = pedidos.filter(pedido => !novosPedidosEmEspera.includes(pedido.id));
  const estadoPedido = (pedido: PedidoBanco) => normalizarEstado(pedido.estado);
  const isDecidido = (pedido: PedidoBanco) => ['aprovado', 'rejeitado'].includes(estadoPedido(pedido));
  const pedidosPendentes = pedidos.filter(pedido => estadoPedido(pedido) === 'pendente');
  const pedidosEmAnalise = pedidos.filter(pedido => ['em_analise', 'em análise'].includes(estadoPedido(pedido)));
  const pedidosAguardamEmpresa = pedidos.filter(pedido => estadoPedido(pedido) === 'mais_info');
  const pedidosDecididos = pedidos.filter(isDecidido);

  const pedidosFiltrados = pedidosParaVistas.filter(pedido => {
    const nome = perfilPorUtilizador.get(pedido.user_id)?.instituicao_nome
      || perfilPorUtilizador.get(pedido.user_id)?.nome
      || '';
    const termo = pesquisa.trim().toLocaleLowerCase('pt-AO');
    const correspondePesquisa = !termo || [
      pedido.id, nome, perfilPorUtilizador.get(pedido.user_id)?.nif ?? '', pedido.finalidade ?? '',
    ].some(valor => valor.toLocaleLowerCase('pt-AO').includes(termo));
    const estado = estadoPedido(pedido);
    const correspondeFiltro =
      filtro === 'todos' ||
      (filtro === 'novos' && estado === 'pendente') ||
      (filtro === 'analise' && ['em_analise', 'em análise'].includes(estado)) ||
      (filtro === 'empresa' && estado === 'mais_info') ||
      (filtro === 'decididos' && isDecidido(pedido));
    return correspondePesquisa && correspondeFiltro;
  });
  const paginaActual = Math.min(pagina, Math.max(0, Math.ceil(pedidosFiltrados.length / pageSize) - 1));
  const pedidosVisiveis = pedidosFiltrados.slice(paginaActual * pageSize, (paginaActual + 1) * pageSize);

  const confirmarDecisao = () => {
    if (!pedidoSelecionado || !decisao) return;
    const notes = observacoes.trim();
    if (decisao !== 'aprovado' && !notes) {
      toast.error(decisao === 'rejeitado'
        ? 'Indica o motivo da recusa.'
        : 'Indica a informação que precisas da empresa.');
      return;
    }
    const amount = Number(valorAprovado.replace(/\s/g, '').replace(',', '.'));
    const term = Number(prazoMeses);
    const rate = Number(taxaJuro.replace(',', '.'));
    if (decisao === 'aprovado' && (!Number.isFinite(amount) || amount <= 0)) {
      toast.error('Indica um valor aprovado válido.');
      return;
    }
    if (decisao === 'aprovado' && (!Number.isInteger(term) || term < 1 || term > 600)) {
      toast.error('Indica o prazo contratual em meses, entre 1 e 600.');
      return;
    }
    if (decisao === 'aprovado' && (!Number.isFinite(rate) || rate < 0)) {
      toast.error('Indica uma taxa de juro válida.');
      return;
    }
    if (decisao === 'aprovado' && taxaJuroPeriodo === 'sem_juros' && rate !== 0) {
      toast.error('Indica taxa zero quando o contrato não prevê juros.');
      return;
    }
    const resumo = decisao === 'aprovado'
      ? `Aprovar ${formatCurrency(amount)} por ${term} meses?`
      : decisao === 'rejeitado'
        ? 'Registar a recusa deste pedido?'
        : 'Pedir informação adicional à empresa?';
    if (!window.confirm(resumo)) return;
    decidirPedido.mutate({
      pedido: pedidoSelecionado,
      decisao,
      observacoes: notes,
      valorAprovado: decisao === 'aprovado' ? amount : undefined,
      prazoMeses: decisao === 'aprovado' ? term : undefined,
      taxaJuro: decisao === 'aprovado' ? rate : undefined,
      taxaJuroPeriodo: decisao === 'aprovado' ? taxaJuroPeriodo : undefined,
    }, {
      onSuccess: () => {
        setDecisao(null);
        setObservacoes('');
        navigate('/financiador/pedidos');
      },
    });
  };

  const abrirFicheiro = async (bucket: 'documentos-adicionais' | 'saft', path: string, nome: string) => {
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 300, { download: nome });
    if (error || !data) {
      toast.error('Não foi possível abrir este documento.');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  const ultimaActualizacao = Math.max(
    bankQuery.dataUpdatedAt,
    pedidosQuery.dataUpdatedAt,
    desembolsosQuery.dataUpdatedAt,
  );

  return (
    <MainLayout title={pageMeta.title} description={pageMeta.description} maxWidth="full">
      <div className="space-y-6">
        <nav aria-label="Navegação estrutural" className="flex items-center gap-2 text-xs text-muted-foreground">
          <Link to="/financiador/dashboard" className="hover:text-foreground">Financiador</Link>
          <span aria-hidden="true">/</span>
          {isDetail && (
            <>
              <Link to="/financiador/pedidos" className="hover:text-foreground">Pedidos</Link>
              <span aria-hidden="true">/</span>
            </>
          )}
          <span aria-current="page" className="text-foreground">{pageMeta.title}</span>
        </nav>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{(banco ?? bancoAssociado)?.nome}</p>
            <p className="text-xs text-muted-foreground">
              {ultimaActualizacao
                ? `Actualizado às ${new Date(ultimaActualizacao).toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' })}`
                : 'Aguardando actualização'}
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={refetchAll} disabled={carregamentoOperacoes}>
            {carregamentoOperacoes ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Actualizar
          </Button>
        </div>

        {novosPedidosEmEspera.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3">
            <p className="text-sm font-medium">{novosPedidosEmEspera.length} {novosPedidosEmEspera.length === 1 ? 'novo pedido' : 'novos pedidos'} recebido{novosPedidosEmEspera.length === 1 ? '' : 's'}.</p>
            <Button size="sm" onClick={() => {
              setNovosPedidosEmEspera([]);
              navigate('/financiador/pedidos?estado=novos');
            }}>
              Ver novos pedidos <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        )}

        {(carregamentoOperacoes || erroOperacoes) && (
          erroOperacoes
            ? <ErrorState onRetry={refetchAll} message="Não foi possível carregar os pedidos ou a carteira da instituição." />
            : <div className="grid gap-4 md:grid-cols-3" role="status" aria-busy="true">
              {[1, 2, 3].map(item => <div key={item} className="h-28 animate-pulse rounded-xl bg-muted" />)}
            </div>
        )}

        {!carregamentoOperacoes && !erroOperacoes && route === '/financiador/dashboard' && (
          <>
            {reembolsosQuery.isError && (
              <ErrorState onRetry={() => void reembolsosQuery.refetch()} message="Não foi possível carregar o estado dos reembolsos." />
            )}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: 'Pedidos novos', value: pedidosPendentes.length, icon: ClipboardList, href: '/financiador/pedidos?estado=novos' },
                { label: 'Em análise', value: pedidosEmAnalise.length, icon: Activity, href: '/financiador/pedidos?estado=analise' },
                { label: 'Decididos', value: pedidosDecididos.length, icon: CheckCircle2, href: '/financiador/pedidos?estado=decididos' },
                { label: 'Desembolsado', value: formatCurrency(totalDesembolsado), icon: Banknote, href: '/financiador/carteira' },
                { label: 'Prestações em incumprimento', value: reembolsosQuery.isError || reembolsosQuery.isLoading ? '—' : String(reembolsosEmIncumprimento ?? 0), icon: CalendarClock, href: '/financiador/cobranca' },
              ].map(({ label, value, icon: Icon, href }) => (
                <Link key={label} to={href} className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <Card className="h-full transition-colors hover:border-primary/40">
                    <CardContent className="p-5">
                      <Icon className="h-5 w-5 text-primary-ink" aria-hidden="true" />
                      <p className="mt-4 text-sm text-muted-foreground">{label}</p>
                      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Pedidos por semana</CardTitle>
                <p className="text-sm text-muted-foreground">Submissões recebidas nas últimas oito semanas.</p>
              </CardHeader>
              <CardContent>
                {pedidosPorSemana.every(semana => semana.pedidos === 0) ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">Ainda não há pedidos recentes para apresentar.</p>
                ) : (
                  <div className="h-56 w-full" role="img" aria-label="Gráfico de pedidos recebidos por semana">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={pedidosPorSemana} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
                        <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                        <XAxis dataKey="semana" tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
                        <Tooltip
                          cursor={{ fill: 'hsl(var(--muted))', opacity: 0.45 }}
                          contentStyle={{ background: 'hsl(var(--background))', borderColor: 'hsl(var(--border))', borderRadius: 8 }}
                          formatter={(value: number) => [value, 'Pedidos']}
                        />
                        <Bar dataKey="pedidos" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Precisa da vossa atenção</CardTitle></CardHeader>
              <CardContent className="divide-y divide-border p-0">
                {[...pedidosParaVistas.filter(pedido => estadoPedido(pedido) === 'pendente'), ...pedidosParaVistas.filter(pedido => estadoPedido(pedido) === 'mais_info')].slice(0, 8).map(pedido => {
                  const perfil = perfilPorUtilizador.get(pedido.user_id);
                  return (
                    <Link key={pedido.id} to={`/financiador/pedidos/${pedido.id}`} className="flex flex-wrap items-center gap-3 px-5 py-4 hover:bg-muted/30">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{perfil?.instituicao_nome || perfil?.nome || 'Empresa não identificada'}</p>
                        <p className="text-xs text-muted-foreground">{pedido.finalidade || 'Finalidade não indicada'} · {formatCurrency(Number(pedido.valor_solicitado))}</p>
                      </div>
                      <PedidoBadge estado={pedido.estado} />
                      <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    </Link>
                  );
                })}
                {pedidosParaVistas.filter(pedido => ['pendente', 'mais_info'].includes(estadoPedido(pedido))).length === 0 && (
                  <p className="p-6 text-sm text-muted-foreground">Não há pedidos a aguardar uma acção da instituição.</p>
                )}
              </CardContent>
            </Card>
          </>
        )}

        {!carregamentoOperacoes && !erroOperacoes && route === '/financiador/pedidos' && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="relative w-full max-w-sm">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  value={pesquisa}
                  onChange={event => updateListParams({ q: event.target.value || null, pagina: null })}
                  placeholder="Pesquisar referência ou empresa"
                  className="pl-9"
                  aria-label="Pesquisar pedidos"
                />
              </div>
              <Tabs value={filtro} onValueChange={value => updateListParams({ estado: value === 'todos' ? null : value, pagina: null })}>
                <TabsList className="h-auto flex-wrap">
                  {[
                    ['todos', 'Todos', pedidos.length],
                    ['novos', 'Novos', pedidosPendentes.length],
                    ['analise', 'Em análise', pedidosEmAnalise.length],
                    ['empresa', 'Aguardam a empresa', pedidosAguardamEmpresa.length],
                    ['decididos', 'Decididos', pedidosDecididos.length],
                  ].map(([value, label, count]) => (
                    <TabsTrigger key={value} value={String(value)}>{label} <span className="ml-1 tabular-nums text-muted-foreground">{count}</span></TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </div>
            {perfisQuery.isError && (
              <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-warning-foreground">
                <p>Não foi possível carregar os nomes ou NIF associados aos pedidos.</p>
                <Button size="sm" variant="outline" onClick={() => void perfisQuery.refetch()}>Tentar de novo</Button>
              </div>
            )}
            {pedidosVisiveis.length === 0 ? (
              <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">Não há pedidos para os filtros seleccionados.</CardContent></Card>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[980px] text-sm">
                  <thead className="sticky top-16 z-10 bg-muted/80 text-xs text-muted-foreground backdrop-blur">
                    <tr>
                      <th className="px-4 py-3 text-left">Referência</th>
                      <th className="px-4 py-3 text-left">Empresa</th>
                      <th className="px-4 py-3 text-left">NIF</th>
                      <th className="px-4 py-3 text-right">Valor pedido</th>
                      <th className="px-4 py-3 text-left">Finalidade</th>
                      <th className="px-4 py-3 text-right">Estimativa Aptus</th>
                      <th className="px-4 py-3 text-left">Estado</th>
                      <th className="px-4 py-3 text-left">Submetido</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {pedidosVisiveis.map(pedido => {
                      const perfil = perfilPorUtilizador.get(pedido.user_id);
                      return (
                        <tr
                          key={pedido.id}
                          data-pedido-row
                          tabIndex={0}
                          onClick={() => navigate(`/financiador/pedidos/${pedido.id}`)}
                          onKeyDown={event => {
                            if (event.key === 'Enter') navigate(`/financiador/pedidos/${pedido.id}`);
                          }}
                          className="cursor-pointer outline-none transition-colors hover:bg-muted/30 focus-visible:bg-muted/40"
                        >
                          <td className="px-4 py-4 font-mono text-xs">{pedido.id.slice(0, 8).toUpperCase()}</td>
                          <td className="px-4 py-4 font-medium">{perfil?.instituicao_nome || perfil?.nome || 'Empresa não identificada'}</td>
                          <td className="px-4 py-4 tabular-nums">{perfil?.nif || '—'}</td>
                          <td className="px-4 py-4 text-right font-medium tabular-nums">{formatCurrency(Number(pedido.valor_solicitado))}</td>
                          <td className="px-4 py-4">{pedido.finalidade || 'Não indicada'}</td>
                          <td className="px-4 py-4 text-right tabular-nums">{pedido.score_no_pedido ?? '—'}</td>
                          <td className="px-4 py-4"><PedidoBadge estado={pedido.estado} /></td>
                          <td className="px-4 py-4 whitespace-nowrap" title={formatarData(pedido.created_at)}>{new Date(pedido.created_at).toLocaleDateString('pt-AO')}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm">
                  <span className="text-muted-foreground">{pedidosFiltrados.length} pedidos</span>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" disabled={paginaActual === 0} onClick={() => updateListParams({ pagina: String(paginaActual - 1) })}>Anterior</Button>
                    <Button variant="outline" size="sm" disabled={(paginaActual + 1) * pageSize >= pedidosFiltrados.length} onClick={() => updateListParams({ pagina: String(paginaActual + 1) })}>Seguinte</Button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {!carregamentoOperacoes && !erroOperacoes && isDetail && (
          pedidoSelecionado ? (
            <div className="space-y-5">
              <Button variant="ghost" size="sm" onClick={() => navigate('/financiador/pedidos')}>
                <ArrowLeft className="mr-2 h-4 w-4" />Voltar aos pedidos
              </Button>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-xs text-muted-foreground">Pedido {pedidoSelecionado.id.slice(0, 8).toUpperCase()}</p>
                  <h2 className="mt-1 text-2xl font-semibold">{perfilPorUtilizador.get(pedidoSelecionado.user_id)?.instituicao_nome || perfilPorUtilizador.get(pedidoSelecionado.user_id)?.nome || 'Empresa não identificada'}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    NIF {perfilPorUtilizador.get(pedidoSelecionado.user_id)?.nif || 'não disponível'} · {pedidoSelecionado.finalidade || 'Finalidade não indicada'}
                  </p>
                </div>
                <PedidoBadge estado={pedidoSelecionado.estado} />
              </div>
              <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.7fr)]">
                <div className="space-y-5">
                  <Card>
                    <CardHeader><CardTitle className="text-base">Resumo do pedido</CardTitle></CardHeader>
                    <CardContent className="grid gap-4 sm:grid-cols-3">
                      <div><p className="text-xs text-muted-foreground">Valor solicitado</p><p className="mt-1 font-semibold tabular-nums">{formatCurrency(Number(pedidoSelecionado.valor_solicitado))}</p></div>
                      <div><p className="text-xs text-muted-foreground">Estimativa Aptus</p><p className="mt-1 font-semibold tabular-nums">{pedidoSelecionado.score_no_pedido ?? '—'}</p></div>
                      <div><p className="text-xs text-muted-foreground">Submetido</p><time className="mt-1 block font-medium" dateTime={pedidoSelecionado.created_at}>{formatarData(pedidoSelecionado.created_at)}</time></div>
                    </CardContent>
                    <p className="px-6 pb-5 text-xs leading-relaxed text-muted-foreground">
                      A pontuação é uma estimativa informativa, não é decisão nem avaliação fiscal. A Aptus não concede crédito nem movimenta dinheiro; a decisão pertence ao financiador.
                    </p>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Utilização indicada pela empresa</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3 sm:grid-cols-2">
                      {[
                        ['Caminho de compra', pedidoSelecionado.dossier?.caminho_compra === 'tomador'
                          ? 'Receber e comprar directamente'
                          : pedidoSelecionado.dossier?.caminho_compra
                            ? 'Pagamento a fornecedor'
                            : 'Não indicado'],
                        ['Beneficiário', typeof pedidoSelecionado.dossier?.beneficiario === 'string'
                          ? pedidoSelecionado.dossier.beneficiario
                          : 'Não indicado'],
                        ['NIF do beneficiário', typeof pedidoSelecionado.dossier?.nif_beneficiario === 'string'
                          ? pedidoSelecionado.dossier.nif_beneficiario
                          : 'Não indicado'],
                        ['Referência do documento', typeof pedidoSelecionado.dossier?.referencia_documento === 'string'
                          ? pedidoSelecionado.dossier.referencia_documento
                          : 'Não indicado'],
                        ['Produtos ou serviços', typeof pedidoSelecionado.dossier?.produtos_pretendidos === 'string'
                          ? pedidoSelecionado.dossier.produtos_pretendidos
                          : 'Não indicado'],
                      ].map(([label, value]) => (
                        <div key={label} className="min-w-0">
                          <p className="text-xs text-muted-foreground">{label}</p>
                          <p className="mt-1 break-words text-sm font-medium">{value}</p>
                        </div>
                      ))}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader><CardTitle className="text-base">Documentos partilhados</CardTitle></CardHeader>
                    <CardContent className="space-y-5">
                      {documentosQuery.isError && <ErrorState onRetry={() => void documentosQuery.refetch()} message="Não foi possível carregar os documentos adicionais." />}
                      {documentosQuery.isLoading ? <div className="h-16 animate-pulse rounded-lg bg-muted" /> : documentosQuery.data?.map(documento => (
                        <div key={documento.id} className="flex items-center gap-3 border-b border-border pb-3 last:border-0 last:pb-0">
                          <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{documento.file_name}</p>
                            <p className="text-xs text-muted-foreground">{documento.tipo.replace(/_/g, ' ')} · {new Date(documento.created_at).toLocaleDateString('pt-AO')}</p>
                          </div>
                          <Button variant="outline" size="sm" onClick={() => void abrirFicheiro('documentos-adicionais', documento.file_path, documento.file_name)}>
                            <Download className="mr-2 h-4 w-4" />Abrir
                          </Button>
                        </div>
                      ))}
                      {!documentosQuery.isLoading && !documentosQuery.isError && !documentosQuery.data?.length && (
                        <p className="text-sm text-muted-foreground">Não há documentos adicionais associados a este pedido.</p>
                      )}
                      {saftQuery.isError && <ErrorState onRetry={() => void saftQuery.refetch()} message="Não foi possível carregar os ficheiros SAF-T partilhados." />}
                      {saftQuery.isLoading ? <div className="h-16 animate-pulse rounded-lg bg-muted" /> : saftQuery.data?.map(ficheiro => (
                        <div key={ficheiro.id} className="flex items-center gap-3 border-t border-border pt-3">
                          <ShieldCheck className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{ficheiro.file_name}</p>
                            <p className="text-xs text-muted-foreground">{ficheiro.periodo_label || 'Período não indicado'} · {ficheiro.num_documentos} documentos · {formatCurrency(Number(ficheiro.total_vendas))}</p>
                          </div>
                          <Button variant="outline" size="sm" disabled={!ficheiro.file_path} onClick={() => ficheiro.file_path && void abrirFicheiro('saft', ficheiro.file_path, ficheiro.file_name)}>
                            <Download className="mr-2 h-4 w-4" />Abrir
                          </Button>
                        </div>
                      ))}
                      {!saftQuery.isLoading && !saftQuery.isError && !saftQuery.data?.length && (
                        <p className="text-sm text-muted-foreground">Não há SAF-T validado e partilhado neste pedido.</p>
                      )}
                      <p className="rounded-lg bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
                        A plataforma ainda não disponibiliza um registo de auditoria específico para cada abertura de documento.
                      </p>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Conversa institucional</CardTitle>
                      <p className="text-sm text-muted-foreground">
                        Mensagens e documentos partilhados entre a vossa instituição e a empresa para este pedido.
                      </p>
                    </CardHeader>
                    <CardContent>
                      <ConversaPedido pedidoId={pedidoSelecionado.id} />
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader><CardTitle className="text-base">Histórico registado</CardTitle></CardHeader>
                    <CardContent>
                      {eventosQuery.isError ? (
                        <ErrorState onRetry={() => void eventosQuery.refetch()} message="Não foi possível carregar o histórico de eventos." />
                      ) : eventosQuery.isLoading ? (
                        <div className="space-y-2" role="status" aria-busy="true">
                          {[1, 2, 3].map(item => <div key={item} className="h-12 animate-pulse rounded-lg bg-muted" />)}
                          <span className="sr-only">A carregar eventos do pedido</span>
                        </div>
                      ) : (
                        <ol className="divide-y divide-border">
                          {(eventosQuery.data ?? []).filter(evento => evento.pedido_id === pedidoSelecionado.id).map(evento => (
                            <li key={evento.id} className="flex flex-wrap justify-between gap-2 py-3 first:pt-0">
                              <div>
                                <p className="text-sm font-medium">{evento.tipo.replace(/_/g, ' ')}</p>
                                <p className="text-xs text-muted-foreground">{evento.actor_user_id ? `Utilizador · ${evento.actor_user_id.slice(0, 8)}` : 'Autor não registado'}</p>
                              </div>
                              <time className="text-xs text-muted-foreground" dateTime={evento.created_at}>{formatarData(evento.created_at)}</time>
                            </li>
                          ))}
                          {(eventosQuery.data ?? []).filter(evento => evento.pedido_id === pedidoSelecionado.id).length === 0 && (
                            <li className="py-2 text-sm text-muted-foreground">Ainda não há eventos disponíveis para este pedido.</li>
                          )}
                        </ol>
                      )}
                    </CardContent>
                  </Card>
                </div>

                <Card className="h-fit xl:sticky xl:top-24">
                  <CardHeader><CardTitle className="text-base">Decisão da instituição</CardTitle></CardHeader>
                  <CardContent className="space-y-4">
                    <p className="text-sm leading-relaxed text-muted-foreground">Escolhe a acção e regista a fundamentação. A decisão é sempre do financiador.</p>
                    <div className="grid gap-2">
                      <Button type="button" variant={decisao === 'aprovado' ? 'default' : 'outline'} onClick={() => setDecisao('aprovado')}>Aprovar</Button>
                      <Button type="button" variant={decisao === 'mais_info' ? 'default' : 'outline'} onClick={() => setDecisao('mais_info')}>Pedir mais informação</Button>
                      <Button type="button" variant={decisao === 'rejeitado' ? 'destructive' : 'outline'} onClick={() => setDecisao('rejeitado')}>Recusar</Button>
                    </div>
                    {decisao && (
                      <>
                        {decisao === 'aprovado' && (
                          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                            <div className="space-y-1.5">
                              <Label htmlFor="valor-aprovado">Valor aprovado (Kz)</Label>
                              <Input id="valor-aprovado" type="number" min="1" value={valorAprovado || String(pedidoSelecionado.valor_solicitado)} onChange={event => setValorAprovado(event.target.value)} />
                            </div>
                            <div className="space-y-1.5">
                              <Label htmlFor="prazo-aprovado">Prazo (meses)</Label>
                              <Input id="prazo-aprovado" type="number" min="1" max="600" value={prazoMeses} onChange={event => setPrazoMeses(event.target.value)} />
                            </div>
                            <div className="space-y-1.5">
                              <Label htmlFor="taxa-aprovada">Taxa contratual (%)</Label>
                              <Input id="taxa-aprovada" type="number" min="0" step="0.01" value={taxaJuro} onChange={event => setTaxaJuro(event.target.value)} />
                            </div>
                            <div className="space-y-1.5">
                              <Label htmlFor="periodo-taxa">Periodicidade</Label>
                              <select id="periodo-taxa" className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" value={taxaJuroPeriodo} onChange={event => { setTaxaJuroPeriodo(event.target.value); if (event.target.value === 'sem_juros') setTaxaJuro('0'); }}>
                                <option value="sem_juros">Sem juros</option>
                                <option value="mensal">Mensal</option>
                                <option value="anual">Anual</option>
                                <option value="flat">Flat</option>
                                <option value="outro">Outra</option>
                              </select>
                            </div>
                          </div>
                        )}
                        <div className="space-y-1.5">
                          <Label htmlFor="observacoes-decisao">
                            {decisao === 'rejeitado' ? 'Motivo da recusa' : decisao === 'mais_info' ? 'Informação solicitada' : 'Observações'}
                          </Label>
                          <Textarea id="observacoes-decisao" value={observacoes} onChange={event => setObservacoes(event.target.value)} rows={4} />
                        </div>
                        <Button className="w-full" onClick={confirmarDecisao} disabled={decidirPedido.isPending}>
                          {decidirPedido.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          Confirmar decisão
                        </Button>
                      </>
                    )}
                    <p className="border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
                      A Aptus não concede crédito nem movimenta dinheiro. Regista a decisão que a vossa instituição tomar.
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          ) : (
            <ErrorState onRetry={() => void pedidosQuery.refetch()} message="Este pedido não está disponível para a vossa instituição." />
          )
        )}

        {!carregamentoOperacoes && !erroOperacoes && (route === '/financiador/carteira' || route === '/financiador/desembolsos' || route === '/financiador/cobranca') && (
          <div className="space-y-5">
            {reembolsosQuery.isError && <ErrorState onRetry={() => void reembolsosQuery.refetch()} message="Não foi possível carregar os cronogramas de reembolso." />}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Operações registadas</h2>
                <p className="text-sm text-muted-foreground">Os dados apresentados vêm dos registos da vossa instituição.</p>
                <p className="mt-1 text-xs text-muted-foreground">A plataforma ainda não disponibiliza a associação de comprovativos de desembolso nesta vista.</p>
              </div>
              <Button asChild variant="outline"><Link to="/banco?tab=creditos">Gerir desembolsos e comprovativos <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
            </div>
            {desembolsos.length === 0 ? (
              <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">Ainda não há desembolsos registados para esta instituição.</CardContent></Card>
            ) : desembolsos.map(desembolso => {
              const parcelas = reembolsosQuery.data?.filter(parcela => parcela.desembolso_id === desembolso.id) ?? [];
              return (
                <Card key={desembolso.id}>
                  <CardContent className="space-y-4 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">{formatCurrency(Number(desembolso.valor))}</p>
                        <p className="mt-1 font-mono text-xs text-muted-foreground">{desembolso.referencia || desembolso.id.slice(0, 8).toUpperCase()}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{desembolso.banco_destino || 'Banco de destino não indicado'} · {desembolso.iban_destino || 'IBAN não indicado'}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <PedidoBadge estado={desembolso.estado} />
                      </div>
                      <p className="w-full text-xs text-muted-foreground">
                        {desembolso.pago_em
                          ? `Pagamento registado em ${new Date(desembolso.pago_em).toLocaleDateString('pt-AO')}`
                          : 'Pagamento ainda não registado'}
                      </p>
                    </div>
                    <div className="border-t border-border pt-3">
                      <p className="mb-2 text-sm font-medium">Prestações de reembolso</p>
                      {reembolsosQuery.isLoading ? (
                        <div className="h-12 animate-pulse rounded-lg bg-muted" />
                      ) : parcelas.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Não há cronograma registado para este desembolso.</p>
                      ) : (
                        <div className="divide-y divide-border">
                          {parcelas.map(parcela => (
                            <div key={parcela.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                              <span className="text-sm">Prestação {parcela.numero_parcela} · {new Date(parcela.data_vencimento).toLocaleDateString('pt-AO')}</span>
                              <span className="font-medium tabular-nums">{formatCurrency(Number(parcela.valor_total))}</span>
                              <PedidoBadge estado={parcela.estado} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {!carregamentoOperacoes && !erroOperacoes && route === '/financiador/configuracoes' && (
          <div className="space-y-5">
            {!banco && (
              <div role="status" className="rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm text-warning-foreground">
                A instituição está inactiva. Podes submeter documentos para revisão; o acesso ao financiamento só será activado após validação da Aptus.
              </div>
            )}
            {bancoAssociado && <DocumentosInstituicao bancoId={bancoAssociado.id} tipoInstituicao={bancoAssociado.tipo} />}
            {requisitosQuery.isError ? (
              <ErrorState onRetry={() => void requisitosQuery.refetch()} message="Não foi possível carregar os documentos necessários configurados." />
            ) : (
              <Card>
                <CardHeader><CardTitle className="text-base">Documentos solicitados nos pedidos</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Estes são os requisitos documentais guardados para a vossa instituição. Critérios numéricos de elegibilidade ainda não são configuráveis na plataforma.
                  </p>
                  {requisitosQuery.isLoading ? <div className="h-16 animate-pulse rounded-lg bg-muted" /> : requisitosQuery.data?.length ? requisitosQuery.data.map(requisito => (
                    <div key={requisito.id} className="flex flex-wrap items-start justify-between gap-3 border-t border-border pt-4">
                      <div>
                        <p className="font-medium">{requisito.title}</p>
                        <p className="mt-1 text-sm text-muted-foreground">{requisito.description || 'Sem instruções adicionais.'}</p>
                      </div>
                      <Badge variant="outline">{requisito.required ? 'Obrigatório' : 'Opcional'}</Badge>
                    </div>
                  )) : <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">Ainda não há documentos necessários configurados.</p>}
                  <Button asChild variant="outline"><Link to="/banco?tab=documentos">Gerir documentos necessários</Link></Button>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {!carregamentoOperacoes && !erroOperacoes && route === '/financiador/equipa' && (
          <Card>
            <CardContent className="flex flex-col items-start gap-4 p-8">
              <Users className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <div className="space-y-2">
                <h2 className="font-semibold">A gestão de acessos da equipa ainda não está disponível</h2>
                <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
                  A plataforma ainda não dispõe de convites ou funções de colaboradores por instituição. Não apresentamos membros ou convites fictícios.
                </p>
              </div>
              <Button asChild variant="outline"><a href="mailto:geral@faktura.ao?subject=Acessos%20da%20equipa%20financiadora">Contactar a Aptus</a></Button>
            </CardContent>
          </Card>
        )}

        {!carregamentoOperacoes && !erroOperacoes && route === '/financiador/reconciliacao' && (
          <Card>
            <CardContent className="flex flex-col items-start gap-4 p-8">
              <Activity className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <div className="space-y-2">
                <h2 className="font-semibold">Reconciliação ainda não disponível</h2>
                <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
                  Não existe um fluxo backend para importar extratos e reconciliar operações. Nenhum resultado é simulado.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {!carregamentoOperacoes && !erroOperacoes && route === '/financiador/cobranca' && reembolsosQuery.isLoading && (
          <p className="sr-only" role="status">A carregar prestações e pagamentos.</p>
        )}

        {!carregamentoOperacoes && !erroOperacoes && route === '/financiador/dashboard' && (
          <Card>
            <CardHeader><CardTitle className="text-base">Actividade semanal dos pedidos</CardTitle></CardHeader>
            <CardContent>
              <div className="flex h-40 items-end gap-2" role="img" aria-label="Pedidos recebidos por semana, calculados a partir dos registos existentes">
                {Array.from({ length: 8 }, (_, index) => {
                  const start = new Date();
                  start.setDate(start.getDate() - (7 - index) * 7);
                  const end = new Date(start);
                  end.setDate(end.getDate() + 7);
                  const count = pedidos.filter(pedido => {
                    const created = new Date(pedido.created_at);
                    return created >= start && created < end;
                  }).length;
                  const max = Math.max(1, ...Array.from({ length: 8 }, (_, weekIndex) => {
                    const weekStart = new Date();
                    weekStart.setDate(weekStart.getDate() - (7 - weekIndex) * 7);
                    const weekEnd = new Date(weekStart);
                    weekEnd.setDate(weekEnd.getDate() + 7);
                    return pedidos.filter(pedido => {
                      const created = new Date(pedido.created_at);
                      return created >= weekStart && created < weekEnd;
                    }).length;
                  }));
                  return (
                    <div key={index} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                      <span className="text-xs tabular-nums text-muted-foreground">{count}</span>
                      <div className="w-full rounded-t bg-primary/80" style={{ height: `${Math.max(count ? 8 : 2, (count / max) * 100)}%` }} />
                      <span className="text-[10px] text-muted-foreground">S-{index + 1}</span>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        <p className="flex items-start gap-2 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
          <Wallet className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          A Aptus organiza informação e regista operações; não concede crédito nem movimenta dinheiro. A decisão de financiamento pertence à instituição.
        </p>
      </div>
    </MainLayout>
  );
}
