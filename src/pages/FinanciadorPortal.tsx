import { useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useMeuBanco, usePedidosBanco, useDesembolsosBanco } from '@/hooks/useBanco';
import { formatCurrency } from '@/lib/format';
import {
  Activity, ArrowRight, Banknote, CalendarClock, CheckCircle2, CircleAlert,
  ClipboardList, Download, FileCheck2, Landmark, LockKeyhole, Settings,
  ShieldCheck, TriangleAlert, Wallet,
} from 'lucide-react';

const navegacao = [
  { href: '/financiador/dashboard', label: 'Resumo' },
  { href: '/financiador/pedidos', label: 'Pedidos' },
  { href: '/financiador/carteira', label: 'Carteira' },
  { href: '/financiador/desembolsos', label: 'Desembolsos' },
  { href: '/financiador/cobranca', label: 'Cobrança' },
  { href: '/financiador/reconciliacao', label: 'Reconciliação' },
  { href: '/financiador/configuracoes', label: 'Configurações' },
] as const;

const pedidosExemplo = [
  { id: 'pedido-041', empresa: 'Comercial Lunda, Lda.', nif: '5001234567', valor: 12500000, prazo: 12, finalidade: 'Compra de mercadoria', score: 742, estado: 'Pendente' },
  { id: 'pedido-042', empresa: 'Serviços Maianga, SA', nif: '5007654321', valor: 8200000, prazo: 9, finalidade: 'Capital de giro', score: 681, estado: 'Mais informação' },
  { id: 'pedido-043', empresa: 'Agro Viana, Lda.', nif: '5009876543', valor: 20000000, prazo: 18, finalidade: 'Equipamento produtivo', score: 716, estado: 'Pendente' },
] as const;

function EstadoBadge({ estado }: { estado: string }) {
  if (estado === 'Aprovado' || estado === 'Confirmado') {
    return <Badge className="bg-primary/15 text-primary-ink">{estado}</Badge>;
  }
  if (estado === 'Em atraso' || estado === 'Rejeitado') {
    return <Badge variant="destructive">{estado}</Badge>;
  }
  return <Badge variant="secondary">{estado}</Badge>;
}

function NavegacaoFinanciador() {
  const location = useLocation();
  return (
    <nav aria-label="Secções do financiador" className="flex gap-2 overflow-x-auto rounded-2xl border border-border bg-card p-2">
      {navegacao.map(item => (
        <Link
          key={item.href}
          to={item.href}
          aria-current={location.pathname.startsWith(item.href) ? 'page' : undefined}
          className={`shrink-0 rounded-full px-4 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            location.pathname.startsWith(item.href)
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

function Resumo({ pedidosReal, desembolsosReal }: { pedidosReal: number; desembolsosReal: number }) {
  const indicadores = [
    { icon: ClipboardList, label: 'Pedidos recebidos', valor: String(pedidosReal || 3), detalhe: '2 a aguardar decisão' },
    { icon: Banknote, label: 'Total desembolsado', valor: formatCurrency(desembolsosReal || 12500000), detalhe: 'Acumulado da carteira' },
    { icon: TriangleAlert, label: 'Em atraso', valor: '1', detalhe: 'Prestação vencida' },
    { icon: CalendarClock, label: 'Próximos 30 dias', valor: '3', detalhe: 'Prestações por vencer' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Badge variant="secondary">Exemplo ilustrativo</Badge>
          <h2 className="mt-3 font-display text-2xl font-semibold">Resumo da carteira</h2>
          <p className="mt-1 text-sm text-muted-foreground">Visão geral das operações, vencimentos e decisões pendentes.</p>
        </div>
        <Button variant="outline" className="rounded-full">
          <Download className="mr-2 h-4 w-4" aria-hidden="true" /> Exportar CSV
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {indicadores.map(({ icon: Icon, label, valor, detalhe }) => (
          <Card key={label} className="rounded-2xl border-border shadow-none">
            <CardContent className="p-5">
              <Icon className="h-5 w-5 text-primary-ink" aria-hidden="true" />
              <p className="mt-4 text-xs text-muted-foreground">{label}</p>
              <p className="mt-1 text-xl font-semibold">{valor}</p>
              <p className="mt-1 text-xs text-muted-foreground">{detalhe}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_0.8fr]">
        <Card className="rounded-2xl border-border shadow-none">
          <CardHeader><CardTitle className="text-lg">Pedidos que precisam de atenção</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {pedidosExemplo.slice(0, 2).map(pedido => (
              <Link key={pedido.id} to={`/financiador/pedidos/${pedido.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-border p-4 hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <div>
                  <p className="font-semibold">{pedido.empresa}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{formatCurrency(pedido.valor)} · Estimativa {pedido.score}</p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-primary-ink" aria-hidden="true" />
              </Link>
            ))}
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-border bg-foreground text-background shadow-none">
          <CardHeader><CardTitle className="text-lg">Próximos vencimentos</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {['20 Dez', '20 Jan', '20 Fev'].map((data, index) => (
              <div key={data} className="flex items-center justify-between rounded-xl border border-background/15 p-3">
                <span className="text-sm">{data}</span>
                <span className="text-sm font-semibold">{formatCurrency([1041667, 1041667, 1041667][index])}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function FilaPedidos() {
  const [filtro, setFiltro] = useState('Todos');
  const pedidos = filtro === 'Todos' ? pedidosExemplo : pedidosExemplo.filter(pedido => pedido.estado === filtro);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold">Pedidos recebidos</h2>
          <p className="mt-1 text-sm text-muted-foreground">Seleciona um pedido para consultar o dossier e decidir.</p>
        </div>
        <Tabs value={filtro} onValueChange={setFiltro}>
          <TabsList className="rounded-full">
            {['Todos', 'Pendente', 'Mais informação'].map(valor => <TabsTrigger key={valor} value={valor} className="rounded-full">{valor}</TabsTrigger>)}
          </TabsList>
        </Tabs>
      </div>

      <div className="space-y-3">
        {pedidos.map(pedido => (
          <Card key={pedido.id} className="rounded-2xl border-border shadow-none">
            <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">{pedido.empresa}</p>
                  <EstadoBadge estado={pedido.estado} />
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{pedido.finalidade} · NIF {pedido.nif}</p>
              </div>
              <div className="grid grid-cols-3 gap-4 text-sm sm:min-w-[280px]">
                <div><p className="text-xs text-muted-foreground">Valor</p><p className="font-semibold">{formatCurrency(pedido.valor)}</p></div>
                <div><p className="text-xs text-muted-foreground">Prazo</p><p className="font-semibold">{pedido.prazo} meses</p></div>
                <div><p className="text-xs text-muted-foreground">Estimativa</p><p className="font-semibold">{pedido.score}</p></div>
              </div>
              <Button asChild variant="outline" className="rounded-full">
                <Link to={`/financiador/pedidos/${pedido.id}`}>Analisar <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" /></Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

function DetalhePedido({ id }: { id: string }) {
  const pedido = pedidosExemplo.find(item => item.id === id) ?? pedidosExemplo[0];
  const [decisao, setDecisao] = useState('mais_info');
  return (
    <div className="space-y-5">
      <Link to="/financiador/pedidos" className="inline-flex rounded-full text-sm text-muted-foreground hover:text-foreground">Voltar aos pedidos</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Badge variant="secondary">Exemplo ilustrativo</Badge>
          <h2 className="mt-3 font-display text-2xl font-semibold">{pedido.empresa}</h2>
          <p className="text-sm text-muted-foreground">Pedido {pedido.id.toUpperCase()} · {pedido.finalidade}</p>
        </div>
        <EstadoBadge estado={pedido.estado} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-4">
          <Card className="rounded-2xl border-border shadow-none">
            <CardHeader><CardTitle className="text-lg">Dossier partilhado</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {[
                ['SAF-T validado', 'Período de 12 meses', 'Validado'],
                ['Certidão fiscal', 'Emissão recente', 'Validado'],
                ['Proforma', 'Fornecedor verificado', 'Validado'],
                ['Comprovativo bancário', 'Titularidade da conta', 'Em validação'],
              ].map(([nome, detalhe, estado]) => (
                <div key={nome} className="flex items-center gap-3 rounded-xl border border-border p-3">
                  <FileCheck2 className="h-5 w-5 shrink-0 text-primary-ink" aria-hidden="true" />
                  <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{nome}</p><p className="text-xs text-muted-foreground">{detalhe}</p></div>
                  <EstadoBadge estado={estado} />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border shadow-none">
            <CardHeader><CardTitle className="text-lg">Análise financeira</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ['Score', `${pedido.score} / 1000`],
                ['Faturação média', formatCurrency(9800000)],
                ['Estabilidade', 'Consistente'],
                ['Concentração', 'Moderada'],
              ].map(([label, valor]) => (
                <div key={label} className="rounded-xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-sm font-semibold">{valor}</p></div>
              ))}
            </CardContent>
          </Card>
        </div>

        <Card className="rounded-2xl border-border shadow-none">
          <CardHeader><CardTitle className="text-lg">Decisão do financiador</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">A decisão é registada pelo financiador. Nenhuma aprovação é automática.</p>
            <Tabs value={decisao} onValueChange={setDecisao}>
              <TabsList className="grid h-auto w-full grid-cols-3">
                <TabsTrigger value="aprovar" className="rounded-full">Aprovar</TabsTrigger>
                <TabsTrigger value="mais_info" className="rounded-full">Mais informação</TabsTrigger>
                <TabsTrigger value="recusar" className="rounded-full">Recusar</TabsTrigger>
              </TabsList>
              <TabsContent value="aprovar" className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2"><Label>Valor aprovado</Label><Input value={String(pedido.valor)} readOnly /></div>
                  <div className="space-y-2"><Label>Prazo</Label><Input value={`${pedido.prazo} meses`} readOnly /></div>
                </div>
              </TabsContent>
              <TabsContent value="mais_info" className="mt-4">
                <Label>Informação solicitada</Label>
                <textarea className="mt-2 min-h-28 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm" value="Confirma a titularidade da conta e a correspondência da proforma." readOnly />
              </TabsContent>
              <TabsContent value="recusar" className="mt-4">
                <Label>Motivo da recusa</Label>
                <textarea className="mt-2 min-h-28 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm" placeholder="Indica o motivo registado para a PME." />
              </TabsContent>
            </Tabs>
            <Button className="w-full rounded-full">Guardar decisão</Button>
            <p className="flex items-center gap-2 text-xs text-muted-foreground"><LockKeyhole className="h-3.5 w-3.5" aria-hidden="true" /> Decisão e acesso ficam registados no trilho de auditoria.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Carteira() {
  const operacoes = [
    { empresa: 'Comercial Lunda, Lda.', valor: 12500000, vencimento: '20 Jan 2027', estado: 'Em curso' },
    { empresa: 'Agro Viana, Lda.', valor: 8000000, vencimento: '20 Dez 2026', estado: 'Em atraso' },
  ];
  return (
    <div className="space-y-5">
      <div><h2 className="font-display text-2xl font-semibold">Carteira ativa</h2><p className="mt-1 text-sm text-muted-foreground">Operações, próximos vencimentos e estados de cobrança.</p></div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[['Total desembolsado', formatCurrency(20500000)], ['Em atraso', formatCurrency(1041667)], ['Taxa de incumprimento', '4,8%']].map(([label, valor]) => (
          <Card key={label} className="rounded-2xl border-border shadow-none"><CardContent className="p-5"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl font-semibold">{valor}</p></CardContent></Card>
        ))}
      </div>
      <Card className="rounded-2xl border-border shadow-none">
        <CardContent className="divide-y divide-border p-0">
          {operacoes.map(operacao => (
            <div key={operacao.empresa} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
              <div className="flex-1"><p className="font-semibold">{operacao.empresa}</p><p className="text-xs text-muted-foreground">Próximo vencimento: {operacao.vencimento}</p></div>
              <p className="font-semibold">{formatCurrency(operacao.valor)}</p>
              <EstadoBadge estado={operacao.estado} />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function PaginaSimples({ titulo, descricao }: { titulo: string; descricao: string }) {
  return (
    <div className="space-y-5">
      <div><h2 className="font-display text-2xl font-semibold">{titulo}</h2><p className="mt-1 text-sm text-muted-foreground">{descricao}</p></div>
      <Card className="rounded-2xl border-border shadow-none">
        <CardContent className="p-6">
          <div className="flex min-h-44 flex-col items-center justify-center text-center">
            <Activity className="h-8 w-8 text-primary-ink" aria-hidden="true" />
            <p className="mt-3 font-semibold">Fluxo em preparação</p>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">Esta área está pronta para integrar os dados estruturados depois da confirmação do esquema.</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function FinanciadorPortal() {
  const location = useLocation();
  const { id } = useParams();
  const { data: banco } = useMeuBanco();
  const { data: pedidos = [] } = usePedidosBanco(banco?.id);
  const { data: desembolsos = [] } = useDesembolsosBanco(banco?.id);
  const totalDesembolsado = useMemo(() => desembolsos.reduce((total, item) => total + Number(item.valor || 0), 0), [desembolsos]);

  const titulos: Record<string, { title: string; description: string }> = {
    '/financiador/dashboard': { title: 'Painel do financiador', description: 'Acompanha pedidos, desembolsos e cobranças.' },
    '/financiador/pedidos': { title: 'Pedidos recebidos', description: 'Analisa dossiers e regista decisões.' },
    '/financiador/carteira': { title: 'Carteira ativa', description: 'Consulta operações em curso e atrasos.' },
    '/financiador/desembolsos': { title: 'Desembolsos', description: 'Regista tranches e comprovativos.' },
    '/financiador/cobranca': { title: 'Cobrança', description: 'Acompanha prestações e pagamentos.' },
    '/financiador/reconciliacao': { title: 'Reconciliação', description: 'Importa extratos e confirma correspondências.' },
    '/financiador/configuracoes': { title: 'Configurações', description: 'Produtos, critérios e comissões.' },
  };
  const meta = titulos[location.pathname] ?? titulos['/financiador/dashboard'];

  let conteudo;
  if (location.pathname === '/financiador/dashboard') conteudo = <Resumo pedidosReal={pedidos.length} desembolsosReal={totalDesembolsado} />;
  else if (location.pathname.startsWith('/financiador/pedidos') && id) conteudo = <DetalhePedido id={id} />;
  else if (location.pathname === '/financiador/pedidos') conteudo = <FilaPedidos />;
  else if (location.pathname === '/financiador/carteira') conteudo = <Carteira />;
  else if (location.pathname === '/financiador/desembolsos') conteudo = <PaginaSimples titulo="Desembolsos" descricao="Tranches, referências e comprovativos." />;
  else if (location.pathname === '/financiador/cobranca') conteudo = <PaginaSimples titulo="Cobrança" descricao="Prestações a vencer, pagas e em atraso." />;
  else if (location.pathname === '/financiador/reconciliacao') conteudo = <PaginaSimples titulo="Reconciliação" descricao="Importação manual de CSV e PDF." />;
  else conteudo = <PaginaSimples titulo="Configurações" descricao="Produtos, elegibilidade, limites e comissões." />;

  return (
    <MainLayout title={meta.title} description={meta.description}>
      <div className="space-y-6">
        <NavegacaoFinanciador />
        {conteudo}
      </div>
    </MainLayout>
  );
}
