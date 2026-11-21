import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Link } from 'react-router-dom';
import { Anel, ETAPAS_CICLO_GIRO } from '@/components/brand/Anel';
import { WaitlistForm } from '@/components/landing/WaitlistForm';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import heroBusiness from '@/assets/hero-business.jpg';
import teamCollab from '@/assets/team-collab.jpg';
import bancoAnalise from '@/assets/banco-analise.jpg';
import giroSymbol from '@/assets/giro-symbol.svg';
import logoGiro from '@/assets/giro-logo-light.svg';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { track } from '@/lib/track';
import {
  ArrowLeft, ArrowRight, Boxes, CalendarDays, Check, CheckCircle2, Clock3,
  FileCheck2, FileText, Landmark, Mail, Pause, Play, Receipt, Repeat, Send,
  Upload, TrendingUp, Wallet,
} from 'lucide-react';

const etapasIlustradas = [
  {
    titulo: 'A venda começa o ciclo',
    descricao: 'A empresa regista as vendas e prepara o SAF-T para organizar a informação da actividade.',
    estado: 'Vendas registadas',
  },
  {
    titulo: 'Os documentos formam o dossier',
    descricao: 'O SAF-T e os documentos da empresa ficam reunidos para consulta e preparação do pedido.',
    estado: 'Dossier organizado',
  },
  {
    titulo: 'O pedido segue para análise',
    descricao: 'A empresa escolhe um financiador e partilha os documentos seleccionados com o seu consentimento.',
    estado: 'À espera de análise',
  },
  {
    titulo: 'O financiador decide',
    descricao: 'Se decidir financiar, o próprio financiador define as condições e efectua o desembolso.',
    estado: 'Decisão do financiador',
  },
  {
    titulo: 'A compra fica documentada',
    descricao: 'A empresa acompanha a compra e associa a factura real à proforma apresentada.',
    estado: 'Compra documentada',
  },
  {
    titulo: 'O retorno é acompanhado',
    descricao: 'Os comprovativos e as prestações contratuais ficam registados no percurso do pedido.',
    estado: 'Acompanhamento do reembolso',
  },
] as const;

const iconesEtapaIlustrada = [Receipt, FileCheck2, Send, Wallet, Boxes, Repeat] as const;

function VisualEtapa({ etapa }: { etapa: number }) {
  if (etapa === 0) {
    const vendas = [34, 52, 43, 74, 58, 88];
    return (
      <div className="rounded-2xl border border-border bg-muted/40 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Resumo de vendas</p>
            <p className="text-xs text-muted-foreground">Dados ilustrativos · SAF-T (AO)</p>
          </div>
          <Upload className="h-5 w-5 text-primary" aria-hidden="true" />
        </div>
        <div className="mt-5 flex h-28 items-end gap-2" role="img" aria-label="Gráfico ilustrativo de vendas mensais">
          {vendas.map((valor, indice) => (
            <div key={indice} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="w-full rounded-t-md bg-primary/70" style={{ height: `${valor}%` }} />
              <span className="text-[10px] text-muted-foreground">{['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun'][indice]}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-border bg-background p-3 text-xs text-muted-foreground">
          <FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          SAF-T exportado do software de facturação
        </div>
      </div>
    );
  }

  if (etapa === 1) {
    return (
      <div className="space-y-3 rounded-2xl border border-border bg-muted/40 p-4 sm:p-5">
        <div>
          <p className="text-sm font-semibold">Documentos do dossier</p>
          <p className="text-xs text-muted-foreground">Exemplo ilustrativo de organização</p>
        </div>
        {['SAF-T (AO)', 'Dados da empresa', 'Documentos comerciais'].map(documento => (
          <div key={documento} className="flex items-center gap-3 rounded-xl border border-border bg-background p-3">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="text-sm">{documento}</span>
            <span className="ml-auto text-xs text-muted-foreground">No dossier</span>
          </div>
        ))}
      </div>
    );
  }

  if (etapa === 2) {
    return (
      <div className="space-y-3 rounded-2xl border border-border bg-muted/40 p-4 sm:p-5">
        <div>
          <p className="text-sm font-semibold">Proformas do pedido</p>
          <p className="text-xs text-muted-foreground">Orçamento ilustrativo · não é factura fiscal</p>
        </div>
        {[
          { nome: 'Matéria-prima', valor: '1.200.000 Kz', estado: 'Proforma' },
          { nome: 'Stock', valor: '800.000 Kz', estado: 'Proforma' },
          { nome: 'Equipamento', valor: '500.000 Kz', estado: 'A confirmar' },
        ].map(item => (
          <div key={item.nome} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background p-3">
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-primary" aria-hidden="true" />
              <span className="text-sm font-medium">{item.nome}</span>
            </div>
            <span className="text-xs text-muted-foreground">{item.valor} · {item.estado}</span>
          </div>
        ))}
      </div>
    );
  }

  if (etapa === 3) {
    return (
      <div className="space-y-3 rounded-2xl border border-border bg-muted/40 p-4 sm:p-5">
        <div>
          <p className="text-sm font-semibold">Decisão e desembolso</p>
          <p className="text-xs text-muted-foreground">Exemplo ilustrativo · acção do financiador</p>
        </div>
        <div className="flex items-start gap-3 rounded-xl border border-primary/30 bg-background p-4">
          <Landmark className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold">Análise pelo financiador</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">O financiador define as condições, decide e efectua qualquer desembolso.</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-border bg-background p-4">
          <Clock3 className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">O estado é registado para acompanhamento.</p>
        </div>
      </div>
    );
  }

  if (etapa === 4) {
    return (
      <div className="space-y-3 rounded-2xl border border-border bg-muted/40 p-4 sm:p-5">
        <div>
          <p className="text-sm font-semibold">Compra e comprovativos</p>
          <p className="text-xs text-muted-foreground">Fluxo de documentos ilustrativo</p>
        </div>
        {[
          { nome: 'Valor da proforma', progresso: 100 },
          { nome: 'Compra registada', progresso: 65 },
          { nome: 'Factura anexada', progresso: 35 },
        ].map(item => (
          <div key={item.nome} className="rounded-xl border border-border bg-background p-3">
            <div className="mb-2 flex items-center justify-between gap-2 text-xs">
              <span>{item.nome}</span><span className="text-muted-foreground">{item.progresso}%</span>
            </div>
            <Progress value={item.progresso} className="h-2" aria-label={`${item.nome}, exemplo ilustrativo`} />
          </div>
        ))}
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
          A factura real substitui a proforma no dossier.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-muted/40 p-4 sm:p-5">
      <div>
        <p className="text-sm font-semibold">Calendário de reembolso</p>
        <p className="text-xs text-muted-foreground">Exemplo ilustrativo · conforme o contrato</p>
      </div>
      {[1, 2, 3].map((parcela, indice) => (
        <div key={parcela} className="flex items-center gap-3 rounded-xl border border-border bg-background p-3">
          {indice === 0
            ? <Check className="h-4 w-4 text-primary" aria-hidden="true" />
            : <CalendarDays className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
          <span className="text-sm">Prestação {parcela}</span>
          <span className="ml-auto text-xs text-muted-foreground">{indice === 0 ? 'Comprovativo registado' : 'Por acompanhar'}</span>
        </div>
      ))}
    </div>
  );
}

function PainelEtapaIlustrada({ etapa }: { etapa: number }) {
  const Icon = iconesEtapaIlustrada[etapa];
  const tituloDocumento = etapa === 0
    ? 'SAF-T (AO)'
    : etapa === 2
      ? 'Proforma comercial'
      : etapa === 4
        ? 'Factura da compra'
        : etapa === 5
          ? 'Comprovativo'
          : 'Dossier da empresa';

  return (
    <div key={etapa} className="animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-semibold">{tituloDocumento}</p>
            <p className="text-xs text-muted-foreground">{etapasIlustradas[etapa].estado}</p>
          </div>
        </div>
        <span className="rounded-full bg-muted px-3 py-1 text-[11px] font-medium text-muted-foreground">Exemplo ilustrativo</span>
      </div>

      <div className="mt-5">
        <VisualEtapa etapa={etapa} />
      </div>

      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{etapasIlustradas[etapa].descricao}</p>
      <p className="mt-3 flex items-start gap-2 rounded-xl border border-border p-3 text-xs leading-relaxed text-muted-foreground">
        <Landmark className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        O Giro regista e apresenta informação. Não concede crédito nem movimenta dinheiro.
      </p>
    </div>
  );
}

interface ParceiroLanding {
  id: string;
  partner_type: 'empresa' | 'fornecedor' | 'financiador';
  display_name: string;
  logo_url: string;
}

type LandingPublicSchema = Database & {
  public: Database['public'] & {
    Views: Database['public']['Views'] & {
      landing_partners_public: {
        Row: ParceiroLanding;
        Relationships: [];
      };
    };
  };
};

const tipoParceiro: Record<ParceiroLanding['partner_type'], string> = {
  empresa: 'Empresa',
  fornecedor: 'Fornecedor da Rede Giro',
  financiador: 'Financiador',
};

function CartaoParceiro({ parceiro }: { parceiro: ParceiroLanding }) {
  const iniciais = parceiro.display_name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(palavra => palavra[0])
    .join('')
    .toUpperCase();

  return (
    <div
      role="listitem"
      aria-label={`${parceiro.display_name}, ${tipoParceiro[parceiro.partner_type]}`}
      className="flex w-56 shrink-0 items-center gap-3 rounded-2xl border border-border bg-background p-4"
    >
      <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted/40 text-sm font-bold text-primary">
        <span aria-hidden="true">{iniciais || 'G'}</span>
        <img
          src={parceiro.logo_url}
          alt=""
          aria-hidden="true"
          loading="lazy"
          className="absolute inset-0 h-full w-full bg-background object-contain p-1"
          onError={event => { event.currentTarget.hidden = true; }}
        />
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{parceiro.display_name}</p>
        <p className="mt-1 truncate text-xs text-muted-foreground">{tipoParceiro[parceiro.partner_type]}</p>
      </div>
    </div>
  );
}

const perguntas = [
  {
    pergunta: 'O Giro concede financiamento?',
    resposta: 'Não. O Giro organiza e apresenta informação. O financiador analisa o pedido, decide e, se aprovar, faz o desembolso.',
  },
  {
    pergunta: 'O Giro compra ou antecipa as minhas facturas?',
    resposta: 'Não. O Giro não compra facturas nem antecipa recebíveis. Podes apresentar informação de facturação para apoiar um pedido de financiamento junto de um financiador.',
  },
  {
    pergunta: 'Tenho de comprar a um fornecedor da Rede Giro?',
    resposta: 'Não. A Rede Giro é opcional. Podes indicar outro fornecedor ou receber o valor para comprar, se o financiador permitir esse caminho.',
  },
  {
    pergunta: 'Uma proforma é uma factura fiscal?',
    resposta: 'Não. A proforma é uma proposta comercial e não substitui uma factura fiscal.',
  },
];

export default function LandingPage() {
  const click = (label: string) => track({ event: 'click', section: 'landing', label });
  const [etapaActual, setEtapaActual] = useState(0);
  const [animacaoActiva, setAnimacaoActiva] = useState(true);
  const {
    data: parceiros = [],
    isLoading: carregandoParceiros,
    isError: erroParceiros,
  } = useQuery({
    queryKey: ['parceiros_landing_publica'],
    queryFn: async () => {
      const { data, error } = await (supabase as SupabaseClient<LandingPublicSchema>)
        .from('landing_partners_public')
        .select('id,partner_type,display_name,logo_url')
        .order('display_name');
      if (error) throw error;
      return (data ?? []) as ParceiroLanding[];
    },
  });

  useEffect(() => {
    const movimentoReduzido = window.matchMedia('(prefers-reduced-motion: reduce)');
    const actualizarPreferencia = () => setAnimacaoActiva(!movimentoReduzido.matches);
    actualizarPreferencia();
    movimentoReduzido.addEventListener('change', actualizarPreferencia);
    return () => movimentoReduzido.removeEventListener('change', actualizarPreferencia);
  }, []);

  useEffect(() => {
    if (!animacaoActiva) return;
    const intervalo = window.setInterval(() => {
      setEtapaActual(etapa => (etapa + 1) % ETAPAS_CICLO_GIRO.length);
    }, 4200);
    return () => window.clearInterval(intervalo);
  }, [animacaoActiva]);

  const seleccionarEtapa = (etapa: number) => {
    setEtapaActual(etapa);
    setAnimacaoActiva(false);
    click(`etapa_ciclo_${ETAPAS_CICLO_GIRO[etapa].k}`);
  };

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link
            to="/"
            className="shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            aria-label="Giro, página inicial"
          >
            <img src={logoGiro} alt="Giro" className="h-8 w-auto object-contain sm:h-9" />
          </Link>
          <nav aria-label="Navegação principal" className="flex items-center gap-2 sm:gap-4">
            <a href="#como-funciona" className="hidden rounded-full px-4 py-2 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex">
              Como funciona
            </a>
            <Button asChild variant="ghost" size="sm" className="rounded-full">
              <Link to="/login" onClick={() => click('nav_login')}>Entrar</Link>
            </Button>
            <Button asChild size="sm" className="rounded-full">
              <Link to="/registar" onClick={() => click('nav_registar')}>Criar conta</Link>
            </Button>
          </nav>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:py-24">
        <div className="space-y-6">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-primary">Giro para empresas</p>
          <h1 className="font-display text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
            Dinheiro em movimento com a Giro. O dinheiro gira.
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-muted-foreground sm:text-xl">
            Organiza a facturação, prepara o teu dossier e acompanha pedidos de financiamento com prova em cada passo.
          </p>
          <div className="flex flex-col gap-3 pt-1 sm:flex-row">
            <Button asChild size="lg" className="h-12 rounded-full px-8">
              <Link to="/registar" onClick={() => click('hero_registar')}>Criar conta</Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="h-12 rounded-full px-8">
              <a href="#como-funciona" onClick={() => click('hero_como_funciona')}>Ver como funciona</a>
            </Button>
          </div>
          <Link to="/simulador" onClick={() => click('hero_simulador')} className="inline-flex rounded-full py-2 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Experimentar o simulador
          </Link>
          <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
            O Giro não concede crédito nem movimenta dinheiro. A decisão e o desembolso são sempre do financiador.
          </p>
        </div>
        <div className="relative mx-auto aspect-[4/3] w-full max-w-md overflow-hidden rounded-3xl border border-border bg-muted/40">
          <img
            src={heroBusiness}
            alt="Empresário a organizar o trabalho no computador"
            className="h-full w-full object-cover"
            fetchPriority="high"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-foreground/90 via-foreground/55 to-transparent px-5 pb-5 pt-16 text-background sm:px-7 sm:pb-7">
            <p className="font-display text-lg font-semibold">Da venda ao reembolso</p>
            <p className="mt-1 text-sm text-background/80">Acompanha o ciclo do dinheiro com prova em cada passo.</p>
          </div>
        </div>
      </section>

      <section id="como-funciona" className="scroll-mt-8 bg-muted/40 px-4 py-14 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto max-w-2xl space-y-3 text-center">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-primary">Um processo mais claro</p>
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Vê o dinheiro a girar em cada etapa.</h2>
            <p className="text-muted-foreground">Selecciona uma fase ou deixa o ciclo avançar automaticamente.</p>
          </div>
          <div className="mt-8 grid items-center gap-8 rounded-3xl border border-border bg-background p-5 sm:p-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-12">
            <div className="mx-auto w-full max-w-[220px] sm:max-w-sm">
              <Anel ativo={etapaActual} onSelect={seleccionarEtapa} />
              <p className="mt-5 text-center text-sm font-semibold">{ETAPAS_CICLO_GIRO[etapaActual].curto}</p>
            </div>
            <div className="min-w-0">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                  Etapa {etapaActual + 1} de {ETAPAS_CICLO_GIRO.length}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => setAnimacaoActiva(activa => !activa)}
                  aria-label={animacaoActiva ? 'Pausar animação do ciclo' : 'Retomar animação do ciclo'}
                  aria-pressed={animacaoActiva}
                >
                  {animacaoActiva
                    ? <><Pause className="mr-2 h-4 w-4" aria-hidden="true" />Pausar</>
                    : <><Play className="mr-2 h-4 w-4" aria-hidden="true" />Reproduzir</>}
                </Button>
              </div>
              <h3 className="mb-5 font-display text-2xl font-bold tracking-tight sm:text-3xl">
                {etapasIlustradas[etapaActual].titulo}
              </h3>
              <Card className="overflow-hidden rounded-2xl border-border shadow-none">
                <CardContent className="p-4 sm:p-6">
                  <PainelEtapaIlustrada etapa={etapaActual} />
                </CardContent>
              </Card>
              <div className="mt-5 flex items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full px-4"
                  onClick={() => seleccionarEtapa((etapaActual - 1 + ETAPAS_CICLO_GIRO.length) % ETAPAS_CICLO_GIRO.length)}
                  aria-label="Ver etapa anterior"
                >
                  <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />Anterior
                </Button>
                <span aria-live="polite" className="hidden text-xs text-muted-foreground sm:inline">
                  {ETAPAS_CICLO_GIRO[etapaActual].curto}
                </span>
                <Button
                  type="button"
                  size="sm"
                  className="rounded-full px-4"
                  onClick={() => seleccionarEtapa((etapaActual + 1) % ETAPAS_CICLO_GIRO.length)}
                  aria-label="Ver etapa seguinte"
                >
                  Seguinte<ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="financiamento" className="scroll-mt-8 mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-2 lg:items-center">
        <div className="space-y-4">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-primary">Financiamento ligado à facturação</p>
          <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Mostra a actividade. O financiador avalia.</h2>
          <p className="leading-relaxed text-muted-foreground">
            Usa os teus dados de facturação e documentos comerciais para preparar um pedido. O financiador define os critérios, analisa o dossier e decide se financia.
          </p>
          <p className="leading-relaxed text-muted-foreground">
            O Giro não é uma instituição financeira, não compra facturas e não garante aprovação, pagamento ou entrega.
          </p>
          <figure className="overflow-hidden rounded-2xl border border-border">
            <img
              src={teamCollab}
              alt="Equipa a analisar documentos e a colaborar numa reunião"
              className="h-40 w-full object-cover sm:h-48"
              loading="lazy"
            />
            <figcaption className="bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
              A empresa prepara o dossier; o financiador analisa e decide.
            </figcaption>
          </figure>
        </div>
        <Card className="overflow-hidden rounded-3xl border-border bg-foreground text-background shadow-none">
          <img
            src={bancoAnalise}
            alt="Profissionais a analisar informação financeira"
            className="h-48 w-full object-cover sm:h-56"
            loading="lazy"
          />
          <CardContent className="p-6 sm:p-8">
            <h3 className="font-display text-xl font-semibold">Escolhe como fazer a compra</h3>
            <ul className="mt-5 space-y-4 text-sm leading-relaxed">
              <li><strong>Na Rede Giro:</strong> fornecedor verificado, se for a opção certa para ti.</li>
              <li><strong>Noutro fornecedor:</strong> apresenta a proforma e acompanha os comprovativos.</li>
              <li><strong>Compra por tua conta:</strong> apenas quando o financiador autorizar esse caminho.</li>
            </ul>
            <p className="mt-5 border-t border-background/20 pt-4 text-xs leading-relaxed text-background/75">
              A participação na Rede Giro é opcional. O financiador decide as condições do pedido.
            </p>
          </CardContent>
        </Card>
      </section>

      <section id="rede-giro" aria-labelledby="parceiros-giro" className="scroll-mt-8 overflow-hidden border-y border-border bg-muted/40 py-10 sm:py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-6 text-center">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-primary">Rede Giro</p>
            <h2 id="parceiros-giro" className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Empresas, fornecedores e financiadores
            </h2>
          </div>
          {carregandoParceiros ? (
            <p className="py-6 text-center text-sm text-muted-foreground">A carregar parceiros...</p>
          ) : erroParceiros ? (
            <p role="status" className="py-6 text-center text-sm text-muted-foreground">
              Não foi possível carregar os parceiros. Tenta novamente mais tarde.
            </p>
          ) : parceiros.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Os parceiros aprovados e seleccionados pela administração serão apresentados aqui.
            </p>
          ) : (
            <div
              role="list"
              aria-label="Empresas, fornecedores da Rede Giro e financiadores seleccionados"
              tabIndex={0}
              className="giro-partners-viewport overflow-hidden rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <div className="giro-partners-track flex w-max py-2">
                <div className="flex gap-4">
                  {parceiros.map(parceiro => <CartaoParceiro key={parceiro.id} parceiro={parceiro} />)}
                </div>
                <div className="giro-partners-clone flex gap-4" aria-hidden="true">
                  {parceiros.map(parceiro => <CartaoParceiro key={`clone-${parceiro.id}`} parceiro={parceiro} />)}
                </div>
              </div>
            </div>
          )}
          <p className="mt-4 text-center text-xs text-muted-foreground">
            A presença na rede não representa recomendação nem garantia do Giro.
          </p>
        </div>
      </section>

      <section className="bg-muted/40 px-4 py-14 sm:px-6 sm:py-20">
        <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-primary">Sem confusões</p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">Perguntas frequentes</h2>
          </div>
          <div className="space-y-3">
            {perguntas.map((item) => (
              <details key={item.pergunta} className="group rounded-2xl border border-border bg-background p-5">
                <summary className="cursor-pointer list-none pr-6 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {item.pergunta}
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{item.resposta}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section id="lancamento" className="scroll-mt-8 px-4 py-14 sm:px-6 sm:py-20">
        <div className="mx-auto grid max-w-6xl gap-8 rounded-3xl bg-primary p-6 text-primary-foreground sm:p-10 lg:grid-cols-[1fr_0.9fr] lg:items-center">
          <div>
            <h2 className="font-display text-2xl font-bold sm:text-3xl">Começa por organizar o teu negócio.</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-primary-foreground/85">Cria uma conta ou deixa o teu e-mail para receber novidades sobre o Giro.</p>
            <Button asChild variant="secondary" size="lg" className="mt-5 h-12 rounded-full px-8">
              <Link to="/registar" onClick={() => click('cta_final_registar')}>Criar conta</Link>
            </Button>
          </div>
          <div className="rounded-2xl bg-background p-4 text-foreground sm:p-5">
            <WaitlistForm />
          </div>
        </div>
      </section>

      <footer className="bg-foreground px-4 py-10 text-background sm:px-6 sm:py-14">
        <div className="mx-auto max-w-6xl">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.4fr_0.8fr_0.8fr_1fr] lg:gap-10">
            <div>
              <Link to="/" className="inline-flex items-center gap-3 rounded-xl font-display text-xl font-bold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-foreground">
                <img src={giroSymbol} alt="" className="h-10 w-10" aria-hidden="true" />
                Giro
              </Link>
              <p className="mt-4 max-w-xs text-sm font-medium leading-relaxed text-background/90">
                Dinheiro em movimento com a Giro. O dinheiro gira.
              </p>
              <p className="mt-3 max-w-sm text-xs leading-relaxed text-background/65">
                O Giro organiza, regista e informa. Não concede crédito, não decide nem movimenta dinheiro. A decisão e o desembolso cabem ao financiador.
              </p>
            </div>

            <nav aria-label="Explorar a Giro" className="space-y-3">
              <h2 className="text-sm font-semibold">Explorar</h2>
              <a href="#como-funciona" className="block w-fit rounded-sm text-sm text-background/70 hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Como funciona</a>
              <a href="#financiamento" className="block w-fit rounded-sm text-sm text-background/70 hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Financiamento</a>
              <a href="#rede-giro" className="block w-fit rounded-sm text-sm text-background/70 hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Rede Giro</a>
              <a href="#lancamento" className="block w-fit rounded-sm text-sm text-background/70 hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Criar conta</a>
            </nav>

            <nav aria-label="Informação legal" className="space-y-3">
              <h2 className="text-sm font-semibold">Informação legal</h2>
              <Link to="/termos" className="block w-fit rounded-sm text-sm text-background/70 hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Termos de utilização</Link>
              <Link to="/privacidade" className="block w-fit rounded-sm text-sm text-background/70 hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Política de privacidade</Link>
              <Link to="/simulador" className="block w-fit rounded-sm text-sm text-background/70 hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Simulador</Link>
            </nav>

            <div className="space-y-3">
              <h2 className="text-sm font-semibold">Fala connosco</h2>
              <a
                href="mailto:geral@faktura.ao"
                className="inline-flex items-center gap-2 rounded-sm text-sm text-background/70 hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                geral@faktura.ao
              </a>
            </div>
          </div>
          <div className="mt-8 border-t border-background/15 pt-5 text-xs text-background/55">
            <p>© {new Date().getFullYear()} Giro. Todos os direitos reservados.</p>
          </div>
        </div>
      </footer>
    </main>
  );
}
