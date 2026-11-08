import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Anel, ETAPAS_CICLO_GIRO, type EtapaAnel } from '@/components/brand/Anel';
import { WaitlistForm } from '@/components/landing/WaitlistForm';
import { track } from '@/lib/track';
import logoGiro from '@/assets/giro-logo-light.svg';
import heroBusiness from '@/assets/hero-business.jpg';
import { PERFIS } from '@/lib/perfis';
import {
  ShieldCheck, Lock, FileText, Calculator, Mail, MapPin, CheckCircle2, LogIn,
  Landmark, Scale, ArrowRight, BadgeCheck, TrendingUp, Building2, Plus,
  Upload, Send, Check, X, Receipt, Truck, Boxes, Repeat, Eye, History,
  FileCheck2, Wallet, ClipboardCheck, Network, Zap, Users,
} from 'lucide-react';

/* ───────────── Imagens: troca aqui por mais fotos quando as tiveres ───────────── */

const IMAGENS = {
  hero: { src: heroBusiness, alt: 'Empresária angolana a trabalhar na sua loja', pos: 'object-[50%_30%]' },
  faixa: { src: heroBusiness, alt: 'Empresários angolanos a analisar o desempenho da empresa', pos: 'object-center' },
  lado: { src: heroBusiness, alt: 'Equipa a rever documentos de um pedido de crédito', pos: 'object-[20%_50%]' },
  final: { src: heroBusiness, alt: 'Comerciante a atender um cliente', pos: 'object-[80%_40%]' },
};

/* ───────────── Dados ───────────── */

type Etapa = EtapaAnel & { titulo: string; texto: string };

const etapas: Etapa[] = [
  {
    ...ETAPAS_CICLO_GIRO[0],
    titulo: 'Vendes e emites faturas',
    texto: 'Tudo começa no que já fazes. O teu software de faturação gera o SAF-T (AO) todos os meses. Sem integrações e sem mudar de sistema.',
  },
  {
    ...ETAPAS_CICLO_GIRO[1],
    titulo: 'O SAF-T vira dossier',
    texto: 'Validamos o ficheiro segundo as regras da AGT e calculamos um score de 0 a 1000 com volume, consistência, crescimento e conformidade fiscal.',
  },
  {
    ...ETAPAS_CICLO_GIRO[2],
    titulo: 'Pedes com a compra definida',
    texto: 'Anexas as proformas do que vais comprar e escolhes como queres comprar: dentro da rede Giro, a outro fornecedor ou com o dinheiro na tua mão. Escolhes também quem recebe o dossier.',
  },
  {
    ...ETAPAS_CICLO_GIRO[3],
    titulo: 'O financiador decide e paga',
    texto: 'A decisão e o desembolso são sempre do financiador. Paga direto ao fornecedor ou, se ele autorizar, ao tomador, com mais controlo depois. O Giro regista e mostra, não move dinheiro.',
  },
  {
    ...ETAPAS_CICLO_GIRO[4],
    titulo: 'Compras e comprovas',
    texto: 'A fatura real substitui a proforma. Se houver despesa fora das categorias aprovadas, o Giro alerta o tomador e o financiador.',
  },
  {
    ...ETAPAS_CICLO_GIRO[5],
    titulo: 'Vendes mais e reembolsas',
    texto: 'O SAF-T seguinte mostra o que as vendas fizeram depois da compra. O retorno e o reembolso ficam registados no mesmo dossier.',
  },
];

const validacoes = ['Estrutura SAF-T (AO)', 'Certificado do software', 'Assinaturas digitais', 'Correspondência de NIF'];

const dimensoes = [
  { n: 'Volume', v: 80 },
  { n: 'Consistência', v: 72 },
  { n: 'Crescimento', v: 64 },
  { n: 'Conformidade fiscal', v: 92 },
];

const mede = [
  'Consistência da faturação ao longo do tempo',
  'Crescimento do volume de vendas',
  'Conformidade fiscal, validada segundo a AGT',
  'Sazonalidade: quando vendes mais e menos',
];

const naoMede = ['Fluxo de caixa real', 'Contas a receber', 'Comportamento bancário', 'Garantia de que vais pagar'];

const paraQuemFinancia = [
  { icon: History, t: 'Rasto de cada documento', d: 'Cada proforma, fatura e comprovativo fica com data, autor e impressão digital.' },
  { icon: Eye, t: 'Acesso só de leitura', d: 'Um link para o financiador escolhido, com validade, e que o tomador pode revogar.' },
  { icon: ShieldCheck, t: 'Tu defines a política', d: 'Escolhes o que aceitas: só pagamento direto ao fornecedor, ou dinheiro ao tomador até um limite, com prazo para comprovar.' },
  { icon: TrendingUp, t: 'Relatório mensal', d: 'Score atualizado, gasto face ao orçamento e estado do reembolso, sem pedires nada.' },
];

const numeros = [
  { valor: '92%', texto: 'das PME em Angola não têm acesso a financiamento (estimativa do IFC)' },
  { valor: '34 mil M USD', texto: 'de défice de financiamento às PME, segundo o IFC' },
  { valor: 'até 90%', texto: 'do crédito às MPME pode ser coberto pela garantia pública do FGC' },
  { valor: '2,5%', texto: 'do activo líquido dos bancos tem de ir para o sector real (Aviso 10 do BNA)' },
];

const emMarcha = [
  {
    icon: Landmark,
    titulo: 'IFC',
    texto: 'Concedeu 50 milhões de USD ao Banco Millennium Atlântico para crédito às PME, mais 50 milhões para comércio internacional.',
  },
  {
    icon: ShieldCheck,
    titulo: 'FGC',
    texto: 'O Fundo de Garantia de Crédito apoiou 216 projectos em 2023, cerca de 106 mil milhões de Kz. A linha Diversifica Mais soma 80 milhões de USD.',
  },
  {
    icon: Scale,
    titulo: 'Aviso 10 do BNA',
    texto: 'Até Maio de 2026: 1.110 operações, 2,23 biliões de Kz contratados e 1,40 bilião já desembolsado.',
  },
];

/* Lista de referência com base nas listas públicas de BFA, Banco Económico e BAI */
const documentos = [
  {
    grupo: 'A empresa',
    itens: [
      'Certidão de registo comercial actualizada',
      'Alvará da actividade económica',
      'NIF e documento de identificação dos sócios e gestores',
      'Acta que nomeia os gestores e autoriza o pedido de crédito',
      'Declaração do beneficiário efectivo final (BEF)',
    ],
  },
  {
    grupo: 'Situação fiscal',
    itens: [
      'Certidão de não devedor da AGT',
      'Certidão de não devedor da Segurança Social',
      'Modelo 1 do Imposto Industrial do último exercício',
      'Comprovativo do IRT do mês anterior e número de trabalhadores',
    ],
  },
  {
    grupo: 'Finanças',
    itens: [
      'Balanço, demonstração de resultados e fluxos de caixa',
      'Balancete analítico do último mês',
      'Relatório e contas dos últimos 3 exercícios, com contas certificadas por contabilista',
      'Mapa de facturação dos últimos 3 anos',
    ],
  },
  {
    grupo: 'O pedido',
    itens: [
      'Carta de pedido: montante, finalidade, prazo e garantias',
      'Plano de negócios, se for crédito ao investimento',
      'Facturas pró-forma ou orçamentos do que vais comprar',
      'Certificação de MPME do INAPEM',
    ],
  },
];

const nivelRapidez = ['Mais lento', 'Médio', 'Mais rápido'];
const nivelControlo = ['Normal', 'Médio', 'Mais controlo depois'];

const caminhos = [
  {
    k: 'rede',
    titulo: 'Compro dentro da rede Giro',
    resumo: 'O fornecedor já está verificado. É o caminho mais rápido.',
    recebe: 'O fornecedor da rede, pago pelo financiador contra a proforma',
    rapidez: 3,
    controlo: 1,
    pedimos: ['Proforma do fornecedor da rede', 'Sem segunda proforma: o fornecedor já foi validado pelo Giro'],
    depois: ['A fatura da compra liga-se ao pedido', 'Histórico de compras e entregas na rede ajuda o próximo pedido'],
  },
  {
    k: 'fora',
    titulo: 'Compro a outro fornecedor',
    resumo: 'Podes comprar a quem já conheces. Fazemos a validação normal.',
    recebe: 'O fornecedor à tua escolha, pago pelo financiador contra a proforma',
    rapidez: 2,
    controlo: 2,
    pedimos: ['Proforma com NIF e validade verificados', 'Segunda proforma comparativa em valores altos'],
    depois: ['A fatura real substitui a proforma', 'Alerta se houver despesa fora do orçamento aprovado'],
  },
  {
    k: 'tomador',
    titulo: 'Recebo o dinheiro e compro eu',
    resumo: 'Só se o financiador autorizar. Pede mais controlo depois da compra.',
    recebe: 'Tu, se o financiador autorizar, em tranches',
    rapidez: 2,
    controlo: 3,
    pedimos: ['Proformas do que vais comprar, por categoria', 'Limite e condições definidos pelo financiador'],
    depois: ['Prazo para comprovar cada compra com a fatura real', 'A tranche seguinte só sai com a anterior comprovada', 'Comprovar a tempo melhora o teu histórico'],
  },
];

const giroResolve = [
  'Histórico de facturação e volume, a partir do SAF-T',
  'Conformidade fiscal, validada segundo a AGT',
  'Sazonalidade, para pedires no momento certo',
  'Orçamento do pedido a partir das proformas',
  'Rede de fornecedores verificados, para compras mais rápidas',
  'Score e dossier prontos para o analista do financiador',
];

const baseLegal = [
  {
    ref: 'Decreto Presidencial n.º 71/25',
    titulo: 'Regime Jurídico das Facturas',
    texto: 'Define o SAF-T (AO) e a facturação electrónica validada pela AGT. O ficheiro de contabilidade entrega-se até 10 de Abril de cada ano.',
  },
  {
    ref: 'Decreto Presidencial n.º 89/23',
    titulo: 'Microcrédito',
    texto: 'Regula as sociedades e os operadores de microcrédito, que concedem empréstimos de baixo valor a micro e pequenos empreendedores. A actividade depende de autorização do BNA.',
  },
  {
    ref: 'Decreto Presidencial n.º 78/12',
    titulo: 'Fundo de Garantia de Crédito',
    texto: 'Cria o FGC, que dá garantias públicas ao crédito bancário das micro, pequenas e médias empresas.',
  },
  {
    ref: 'Lei n.º 30/11',
    titulo: 'Lei das MPME',
    texto: 'Classifica as micro, pequenas e médias empresas. O acesso aos apoios exige as obrigações fiscais regularizadas.',
  },
  {
    ref: 'Aviso n.º 10/2022 do BNA',
    titulo: 'Crédito ao sector real',
    texto: 'Obriga os bancos a canalizar pelo menos 2,5% do activo líquido para o sector real, com juros até 7,5% no investimento e 10% em matéria-prima, insumos e factoring. Pede contabilidade organizada, contas certificadas e situação fiscal regular.',
  },
  {
    ref: 'Lei n.º 14/21',
    titulo: 'Regime Geral das Instituições Financeiras',
    texto: 'Reserva a concessão de crédito às instituições autorizadas pelo BNA. Por isso o Giro não concede crédito: prepara o teu dossier para o apresentares a financiadores autorizados.',
  },
  {
    ref: 'Lei n.º 22/11',
    titulo: 'Protecção de Dados Pessoais',
    texto: 'Regula o tratamento de dados pessoais. O Giro só trata os teus dados com o teu consentimento.',
  },
];

const faq = [
  {
    p: 'O Giro concede crédito?',
    r: 'Não. A concessão de crédito é reservada a instituições autorizadas pelo BNA. O Giro prepara o teu dossier para o apresentares a financiadores autorizados, como as sociedades de microcrédito. Estamos em conversa com financiadores, mas ainda não há acordos anunciados. A decisão e o desembolso são sempre do financiador.',
  },
  {
    p: 'Sou obrigado a comprar dentro da rede Giro?',
    r: 'Não. Comprar dentro da rede é uma escolha tua e é mais rápido, porque os fornecedores já estão verificados. Podes comprar a outro fornecedor, com a validação normal, ou, se o financiador autorizar, receber o dinheiro e comprar tu.',
  },
  {
    p: 'O dinheiro vai para a minha conta ou para o fornecedor?',
    r: 'Depende do que o financiador autorizar. Pode pagar direto ao fornecedor ou entregar o valor ao tomador, normalmente em tranches e com prazo para comprovar as compras. O Giro regista e mostra, não move dinheiro.',
  },
  {
    p: 'O Giro garante os fornecedores da rede?',
    r: 'Não. O Giro verifica os fornecedores e mostra o histórico, mas não garante a entrega, a qualidade nem o pagamento entre empresas. Os acordos de venda a prazo são entre as duas empresas, e o Giro apenas os regista.',
  },
  {
    p: 'O Giro mexe no meu dinheiro?',
    r: 'Não. O Giro não guarda nem movimenta dinheiro. Regista e mostra o percurso do pedido, das proformas aos comprovativos. Os pagamentos são feitos pelo financiador ou por um parceiro licenciado.',
  },
  {
    p: 'O que vê o financiador depois do desembolso?',
    r: 'Só o que tu autorizas: as proformas e faturas ligadas ao pedido, o gasto face ao orçamento e o estado do reembolso. O acesso é de leitura, tem validade e podes revogá-lo. Também vês quando foi aberto.',
  },
  {
    p: 'O Giro garante que o dinheiro é bem aplicado?',
    r: 'Não. O Giro documenta cada passo e alerta quando há despesa fora das categorias aprovadas. A decisão de agir continua a ser do financiador.',
  },
  {
    p: 'Preciso de mudar de software de faturação?',
    r: 'Não. Basta o ficheiro SAF-T que o teu software já gera. Sem integrações e sem migrações.',
  },
  {
    p: 'O que acontece aos meus dados?',
    r: 'Só tratamos os teus dados com o teu consentimento, nos termos da Lei n.º 22/11. O dossier só é partilhado com um financiador quando tu decides.',
  },
  {
    p: 'O que mede o score?',
    r: 'O score mede a consistência da faturação, o crescimento e a conformidade fiscal, a partir do teu SAF-T. Não mede o teu fluxo de caixa real, as contas a receber nem o teu comportamento bancário, e ainda não foi validado como previsão de incumprimento. Por isso não substitui a análise do financiador.',
  },
  {
    p: 'Ter um bom score garante o crédito?',
    r: 'Não. O score torna o teu pedido mais claro para o analista, mas cada financiador aplica os seus próprios critérios.',
  },
  {
    p: 'Que documentos preciso além do SAF-T?',
    r: 'Depende do financiador e da linha. Na secção Documentos tens uma lista de referência. Confirma sempre com o financiador.',
  },
];

const meses = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const procura = [22, 30, 48, 92, 74, 60, 52, 58, 66, 55, 44, 30];
const picoIdx = 3;

/* ───────────── Utilitários ───────────── */

const Ilustrativo = () => <p className="text-[10px] text-muted-foreground/60">Exemplo ilustrativo</p>;

const Titulo = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <h2 className={`font-display text-3xl font-bold leading-[1.08] tracking-tight [text-wrap:balance] md:text-5xl ${className}`}>
    {children}
  </h2>
);

/* ───────────── Painéis de cada etapa (exemplos ilustrativos) ───────────── */

const Linha = ({ a, b, ok = true }: { a: string; b: string; ok?: boolean }) => (
  <li className="flex items-center justify-between gap-3 rounded-xl bg-muted/60 px-4 py-3 text-sm">
    <span>{a}</span>
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${ok ? 'text-primary' : 'text-muted-foreground'}`}>
      {ok && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
      {b}
    </span>
  </li>
);

const Barra = ({ rotulo, valor, extra }: { rotulo: string; valor: number; extra?: string }) => (
  <li>
    <div className="flex justify-between text-xs text-muted-foreground">
      <span>{rotulo}</span>
      <span className="tabular-nums">{extra ?? `${valor}%`}</span>
    </div>
    <div className="mt-1.5 h-2 w-full rounded-full bg-muted">
      <div className="h-full rounded-full bg-primary transition-all duration-700" style={{ width: `${valor}%` }} />
    </div>
  </li>
);

const Nivel = ({ n, rotulo }: { n: number; rotulo: string }) => (
  <div className="flex items-center gap-2.5">
    <span className="flex gap-1" aria-hidden="true">
      {[1, 2, 3].map((k) => (
        <span key={k} className={`h-2 w-7 rounded-full ${k <= n ? 'bg-primary' : 'bg-muted'}`} />
      ))}
    </span>
    <span className="text-xs text-muted-foreground">{rotulo}</span>
  </div>
);

function PainelEtapa({ i }: { i: number }) {
  switch (i) {
    case 0:
      return (
        <div>
          <p className="text-sm font-semibold">Faturação mensal registada</p>
          <div className="mt-5 flex h-36 items-end gap-2" aria-hidden="true">
            {procura.map((v, k) => (
              <div key={k} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                <div className={`w-full rounded-t-md ${k === picoIdx ? 'bg-primary' : 'bg-primary/25'}`} style={{ height: `${v}%` }} />
                <span className="text-[10px] text-muted-foreground/70">{meses[k]}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 flex items-center gap-3 rounded-xl border border-dashed border-primary/40 bg-primary/5 p-3 text-xs text-muted-foreground">
            <Upload className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            SAF-T (AO) exportado do teu software e enviado ao Giro
          </div>
        </div>
      );
    case 1:
      return (
        <div>
          <p className="text-xs text-muted-foreground">Score Giro · conformidade</p>
          <p className="mt-1 font-display text-5xl font-bold tabular-nums">
            782<span className="text-lg font-medium text-muted-foreground"> / 1000</span>
          </p>
          <ul className="mt-5 space-y-3.5">
            {dimensoes.map((d) => (
              <Barra key={d.n} rotulo={d.n} valor={d.v} />
            ))}
          </ul>
        </div>
      );
    case 2:
      return (
        <div>
          <p className="text-sm font-semibold">Orçamento do pedido</p>
          <ul className="mt-4 space-y-2.5">
            <Linha a="Matéria-prima · 1.200.000 Kz" b="Proforma validada" />
            <Linha a="Stock · 800.000 Kz" b="Proforma validada" />
            <Linha a="Equipamento · 500.000 Kz" b="Falta 2.ª proforma" ok={false} />
          </ul>
          <div className="mt-4 flex items-center justify-between rounded-xl border border-primary/30 bg-primary/5 px-4 py-3">
            <span className="text-xs text-muted-foreground">Total do orçamento</span>
            <span className="font-display text-xl font-bold tabular-nums">2.500.000 Kz</span>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">NIF do fornecedor e validade da proforma verificados antes de entrarem no pedido.</p>
        </div>
      );
    case 3:
      return (
        <div>
          <p className="text-sm font-semibold">Desembolso por tranches</p>
          <ol className="mt-4 space-y-2.5">
            <li className="flex items-start gap-3 rounded-xl bg-muted/60 p-4 text-sm">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                <span className="font-medium">Tranche 1 · 1.500.000 Kz</span>
                <span className="block text-xs text-muted-foreground">Paga pelo financiador ao fornecedor, contra a proforma</span>
              </span>
            </li>
            <li className="flex items-start gap-3 rounded-xl border border-dashed border-border p-4 text-sm">
              <Truck className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span>
                <span className="font-medium">Tranche 2 · 1.000.000 Kz</span>
                <span className="block text-xs text-muted-foreground">Fica à espera do comprovativo da tranche 1</span>
              </span>
            </li>
          </ol>
          <div className="mt-4 flex items-start gap-2 rounded-xl bg-primary/5 p-3 text-xs text-muted-foreground">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            O Giro mostra o estado. Quem paga e quem decide é o financiador.
          </div>
        </div>
      );
    case 4:
      return (
        <div>
          <p className="text-sm font-semibold">Para onde vai o dinheiro</p>
          <div className="mt-4 space-y-5">
            {[
              { c: 'Matéria-prima', a: 100, p: 100, f: 80 },
              { c: 'Stock', a: 100, p: 60, f: 30 },
            ].map((r) => (
              <div key={r.c}>
                <p className="text-xs font-medium">{r.c}</p>
                <ul className="mt-2 space-y-2">
                  <Barra rotulo="Aprovado (proforma)" valor={r.a} extra="" />
                  <Barra rotulo="Pago" valor={r.p} extra="" />
                  <Barra rotulo="Comprovado (fatura)" valor={r.f} extra="" />
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">2 documentos em falta · 0 despesas fora do orçamento</p>
        </div>
      );
    default:
      return (
        <div>
          <p className="text-sm font-semibold">Faturação antes e depois da compra</p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-muted/60 p-4">
              <p className="text-xs text-muted-foreground">Antes</p>
              <p className="mt-1 font-display text-xl font-bold tabular-nums">1,8 M Kz</p>
              <p className="text-xs text-muted-foreground">por mês</p>
            </div>
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
              <p className="text-xs text-muted-foreground">Depois</p>
              <p className="mt-1 font-display text-xl font-bold tabular-nums">2,6 M Kz</p>
              <p className="text-xs text-muted-foreground">por mês</p>
            </div>
          </div>
          <ul className="mt-5 space-y-3">
            <Barra rotulo="Reembolso" valor={50} extra="3 de 6 prestações" />
          </ul>
        </div>
      );
  }
}

/* ───────────── Página ───────────── */

export default function LandingPage() {
  const click = (label: string) => track({ event: 'click', section: 'landing', label });

  const [etapa, setEtapa] = useState(0);
  const itemRefs = useRef<(HTMLLIElement | null)[]>([]);
  const [docTab, setDocTab] = useState(0);
  const [caminho, setCaminho] = useState(0);
  const [marcados, setMarcados] = useState<Record<string, boolean>>({});
  const [aba, setAba] = useState<'faq' | 'legal'>('faq');

  useEffect(() => {
    const prev = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = 'smooth';
    return () => {
      document.documentElement.style.scrollBehavior = prev;
    };
  }, []);

  /* A etapa ativa segue o scroll */
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setEtapa(Number((e.target as HTMLElement).dataset.i));
        });
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    itemRefs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  const grupo = documentos[docTab];
  const feitosNoGrupo = useMemo(
    () => grupo.itens.filter((it) => marcados[`${grupo.grupo}:${it}`]).length,
    [grupo, marcados],
  );
  const pctGrupo = Math.round((feitosNoGrupo / grupo.itens.length) * 100);

  const irParaEtapa = (i: number) => {
    setEtapa(i);
    itemRefs.current[i]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    click(`etapa_${etapas[i].k}`);
  };

  return (
    <div className="min-h-screen bg-background text-foreground antialiased">
      {/* NAV flutuante */}
      <div className="sticky top-3 z-50 px-3">
        <header className="mx-auto flex h-14 max-w-5xl items-center justify-between rounded-full border border-border/70 bg-background/80 pl-5 pr-2 shadow-lg backdrop-blur-md">
          <Link to="/" className="flex items-center">
            <img src={logoGiro} alt="Giro" className="h-8 object-contain" />
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-muted-foreground lg:flex" aria-label="Principal">
            <a href="#ciclo" className="transition-colors hover:text-foreground">O ciclo</a>
            <a href="#rede" className="transition-colors hover:text-foreground">A rede Giro</a>
            <a href="#dois-lados" className="transition-colors hover:text-foreground">Para quem financia</a>
            <a href="#documentos" className="transition-colors hover:text-foreground">Documentos</a>
            <a href="#faq" className="transition-colors hover:text-foreground">Perguntas</a>
          </nav>
          <div className="flex items-center gap-1.5">
            <Button asChild variant="ghost" size="sm" className="rounded-full">
              <Link to="/login" title="Entrar" aria-label="Entrar" onClick={() => click('nav_login')}>
                <LogIn className="h-4 w-4 sm:hidden" aria-hidden="true" />
                <span className="hidden sm:inline">Entrar</span>
              </Link>
            </Button>
            <Button asChild size="sm" className="rounded-full px-5">
              <Link to="/simulador" onClick={() => click('nav_simulador')}>Simular crédito</Link>
            </Button>
          </div>
        </header>
      </div>

      {/* HERO */}
      <section className="relative overflow-hidden pb-20 pt-12 md:pb-28 md:pt-20">
        <div
          className="pointer-events-none absolute -right-40 -top-40 -z-10 h-[640px] w-[640px] rounded-full bg-primary/10 blur-3xl"
          aria-hidden="true"
        />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-[1fr_1fr] lg:gap-8">
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
            <p className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3.5 py-1.5 text-sm font-medium text-primary">
              <BadgeCheck className="h-4 w-4" aria-hidden="true" />
              Lançamento em 2026 para empresas em Luanda
            </p>
            <h1 className="mt-6 font-display text-[2.6rem] font-bold leading-[1.02] tracking-tight [text-wrap:balance] md:text-[4.25rem]">
              O dinheiro do teu negócio a dar a volta, com prova em cada passo.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground md:text-lg">
              Envia o teu SAF-T, recebe o teu score e apresenta o dossier a financiadores autorizados. Depois,
              acompanha o crédito da compra ao reembolso, com tudo documentado. Quem compra a fornecedores da rede Giro anda mais depressa.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="h-12 rounded-full px-8 text-base font-semibold">
                <Link to="/simulador" onClick={() => click('hero_simulador')}>
                  <Calculator className="mr-2 h-4 w-4" aria-hidden="true" /> Simular crédito
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 rounded-full px-7 text-base">
                <a href="#lancamento" onClick={() => click('hero_avisem_me')}>Avisem-me no lançamento</a>
              </Button>
            </div>
            <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-sm text-muted-foreground">
              {[
                { icon: ShieldCheck, t: 'Validação segundo a AGT' },
                { icon: Lock, t: 'Dados tratados só com consentimento' },
                { icon: CheckCircle2, t: 'Sem mudar de software' },
              ].map(({ icon: Icon, t }) => (
                <li key={t} className="inline-flex items-center gap-2">
                  <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                  {t}
                </li>
              ))}
            </ul>
          </div>

          <div className="animate-in fade-in zoom-in-95 duration-1000">
            <Anel foto={IMAGENS.hero} />
          </div>
        </div>
      </section>

      {/* O CICLO — o dinheiro a circular, guiado pelo scroll */}
      <section id="ciclo" className="bg-foreground py-20 text-background md:py-28">
        <div className="mx-auto max-w-6xl px-5">
          <div className="max-w-3xl">
            <Titulo>Vê o dinheiro circular, da primeira fatura ao último reembolso.</Titulo>
            <p className="mt-5 max-w-2xl leading-relaxed text-background/70">
              Um pedido de crédito não acaba quando o financiador aprova. O Giro acompanha o percurso inteiro, para que
              quem pede e quem financia vejam o mesmo.
            </p>
          </div>

          <div className="mt-14 grid gap-10 lg:grid-cols-[1fr_1fr] lg:gap-16">
            <ol className="space-y-6 lg:space-y-0">
              {etapas.map((e, i) => {
                const Icon = e.icon;
                const on = etapa === i;
                return (
                  <li
                    key={e.k}
                    ref={(el) => (itemRefs.current[i] = el)}
                    data-i={i}
                    className="lg:flex lg:min-h-[62vh] lg:items-center"
                  >
                    <div className={`w-full transition-opacity duration-500 ${on ? 'opacity-100' : 'lg:opacity-35'}`}>
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="text-sm text-background/60">Passo {i + 1} de {etapas.length}</span>
                      </div>
                      <h3 className="mt-4 font-display text-2xl font-bold tracking-tight md:text-3xl">{e.titulo}</h3>
                      <p className="mt-3 max-w-md leading-relaxed text-background/70">{e.texto}</p>

                      {/* painel inline no telemóvel */}
                      <div className="mt-6 rounded-3xl bg-background p-6 text-foreground lg:hidden">
                        <PainelEtapa i={i} />
                        <div className="mt-5"><Ilustrativo /></div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>

            {/* painel fixo no ecrã grande */}
            <div className="hidden lg:block">
              <div className="sticky top-28 space-y-5">
                <div className="mx-auto w-full max-w-[340px]">
                  <Anel ativo={etapa} onSelect={irParaEtapa} foto={IMAGENS.faixa} />
                </div>
                <div className="rounded-3xl bg-background p-7 text-foreground shadow-2xl">
                  <div key={etapa} className="animate-in fade-in duration-300">
                    <PainelEtapa i={etapa} />
                  </div>
                  <div className="mt-5"><Ilustrativo /></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* A REDE GIRO */}
      <section id="rede" className="bg-muted/40 py-20 md:py-28">
        <div className="mx-auto max-w-6xl px-5">
          <div className="max-w-3xl">
            <Titulo>Compra dentro da rede Giro e anda mais depressa.</Titulo>
            <p className="mt-5 max-w-2xl leading-relaxed text-muted-foreground">
              A rede Giro junta fornecedores já verificados, com SAF-T validado e histórico. Não é obrigatório comprar
              lá. Tu escolhes como queres comprar, e cada financiador define o que aceita em cada caminho.
            </p>
          </div>

          <div className="mt-12 grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
            <div className="space-y-3" role="radiogroup" aria-label="Como queres comprar">
              {caminhos.map((c, i) => {
                const on = caminho === i;
                const Icon = i === 0 ? Network : i === 1 ? Truck : Wallet;
                return (
                  <button
                    key={c.k}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => {
                      setCaminho(i);
                      click(`caminho_${c.k}`);
                    }}
                    className={`flex w-full items-start gap-4 rounded-3xl border p-5 text-left transition-colors ${
                      on ? 'border-primary bg-background shadow-md' : 'border-border bg-background/60 hover:border-primary/40'
                    }`}
                  >
                    <span
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                        on ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary'
                      }`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block font-display font-bold">{c.titulo}</span>
                      <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{c.resumo}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="rounded-3xl border border-border bg-background p-7 shadow-xl md:p-8">
              <div key={caminho} className="animate-in fade-in duration-300">
                <h3 className="font-display text-xl font-bold">{caminhos[caminho].titulo}</h3>
                <p className="mt-4 text-xs text-muted-foreground">Quem recebe o dinheiro</p>
                <p className="mt-1 text-sm font-medium">{caminhos[caminho].recebe}</p>

                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Zap className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Rapidez
                    </p>
                    <div className="mt-2"><Nivel n={caminhos[caminho].rapidez} rotulo={nivelRapidez[caminhos[caminho].rapidez - 1]} /></div>
                  </div>
                  <div>
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Eye className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Controlo depois da compra
                    </p>
                    <div className="mt-2"><Nivel n={caminhos[caminho].controlo} rotulo={nivelControlo[caminhos[caminho].controlo - 1]} /></div>
                  </div>
                </div>

                <div className="mt-6 grid gap-6 sm:grid-cols-2">
                  <div>
                    <p className="text-sm font-semibold">O que pedimos</p>
                    <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-muted-foreground">
                      {caminhos[caminho].pedimos.map((t) => (
                        <li key={t} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> {t}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Depois da compra</p>
                    <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-muted-foreground">
                      {caminhos[caminho].depois.map((t) => (
                        <li key={t} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> {t}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
              <div className="mt-6"><Ilustrativo /></div>
            </div>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-2">
            <div className="rounded-3xl border border-primary/30 bg-primary/5 p-7">
              <h3 className="flex items-center gap-2 font-display font-bold">
                <Users className="h-5 w-5 text-primary" aria-hidden="true" /> Entre empresas da rede
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Quando a rede estiver ativa, um fornecedor poderá vender a prazo a outra empresa da rede, sem
                financiador. O acordo é entre as duas empresas e o Giro regista as faturas, os prazos e os pagamentos.
              </p>
            </div>
            <div className="rounded-3xl border border-border bg-background p-7">
              <h3 className="flex items-center gap-2 font-display font-bold">
                <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" /> O que o Giro não faz
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                O Giro não garante a entrega, a qualidade nem o pagamento entre empresas, não concede crédito e não
                move dinheiro. Verifica, regista e mostra.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* DOIS LADOS */}
      <section id="dois-lados" className="py-20 md:py-28">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div className="relative">
            <div className="overflow-hidden rounded-[2.5rem] rounded-bl-[6rem]">
              <img
                src={IMAGENS.lado.src}
                alt={IMAGENS.lado.alt}
                loading="lazy"
                className={`h-[420px] w-full object-cover md:h-[520px] ${IMAGENS.lado.pos}`}
              />
            </div>
            <div className="absolute -bottom-6 right-4 max-w-[260px] rounded-2xl border border-border bg-background p-4 shadow-xl md:right-[-1.5rem]">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <Eye className="h-4 w-4 text-primary" aria-hidden="true" /> Aberto pelo financiador
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Vês quem abriu o dossier e quando. Podes retirar o acesso quando quiseres.</p>
              <div className="mt-2"><Ilustrativo /></div>
            </div>
          </div>

          <div>
            <Titulo>Quem pede fica com o pedido mais claro. Quem financia fica tranquilo.</Titulo>
            <p className="mt-5 max-w-xl leading-relaxed text-muted-foreground">
              Tu escolhes a que financiadores autorizados enviar o dossier, com o teu consentimento. Sociedades de
              microcrédito autorizadas pelo BNA ou os bancos com que já trabalhas. A decisão e o desembolso são sempre
              deles.
            </p>
            <ul className="mt-9 space-y-6">
              {paraQuemFinancia.map(({ icon: Icon, t, d }) => (
                <li key={t} className="flex gap-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10">
                    <Icon className="h-5 w-5 text-primary" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display font-bold">{t}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{d}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* SCORE: mede / não mede */}
      <section id="dossier" className="bg-muted/40 py-20 md:py-28">
        <div className="mx-auto max-w-6xl px-5">
          <div className="grid gap-12 lg:grid-cols-[1fr_1fr] lg:gap-16">
            <div>
              <Titulo>Um score honesto sobre o que mede.</Titulo>
              <p className="mt-5 max-w-lg leading-relaxed text-muted-foreground">
                Cada ficheiro passa por uma validação automática e só dados validados entram no cálculo. O score ainda
                não foi validado como previsão de incumprimento e não substitui a análise do financiador.
              </p>
              <ul className="mt-8 space-y-3">
                {validacoes.map((v) => (
                  <li key={v} className="flex items-center gap-3 text-sm">
                    <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                    {v}
                  </li>
                ))}
              </ul>
              <div className="mt-8 rounded-2xl border border-border bg-background p-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="font-display font-bold">Sazonalidade</h3>
                    <p className="mt-1 text-sm text-muted-foreground">O mês de pico e o de escassez, para pedires quando rende mais.</p>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-primary">Pico em Abril</span>
                </div>
                <div className="mt-5 flex h-28 items-end gap-1.5" aria-hidden="true">
                  {procura.map((v, k) => (
                    <div key={k} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                      <div className={`w-full rounded-t ${k === picoIdx ? 'bg-primary' : 'bg-primary/25'}`} style={{ height: `${v}%` }} />
                      <span className={`text-[10px] ${k === picoIdx ? 'font-bold text-primary' : 'text-muted-foreground/60'}`}>{meses[k]}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-3"><Ilustrativo /></div>
              </div>
            </div>

            <div className="grid gap-5 self-start">
              <div className="rounded-3xl border border-primary/30 bg-background p-7">
                <h3 className="flex items-center gap-2 font-display font-bold">
                  <Check className="h-5 w-5 text-primary" aria-hidden="true" /> O que mede
                </h3>
                <ul className="mt-4 space-y-3 text-sm leading-relaxed text-muted-foreground">
                  {mede.map((m) => (
                    <li key={m} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> {m}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-3xl border border-border bg-background p-7">
                <h3 className="flex items-center gap-2 font-display font-bold">
                  <X className="h-5 w-5 text-muted-foreground" aria-hidden="true" /> O que não mede
                </h3>
                <ul className="mt-4 space-y-3 text-sm leading-relaxed text-muted-foreground">
                  {naoMede.map((m) => (
                    <li key={m} className="flex items-start gap-2.5">
                      <X className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/60" aria-hidden="true" /> {m}
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-xs leading-relaxed text-muted-foreground/80">
                  Quando o ciclo do dinheiro estiver registado, poderá haver um segundo indicador, separado do score.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAIXA COM FOTO */}
      <section className="py-20 md:py-28">
        <div className="mx-auto max-w-6xl px-5">
          <div className="relative overflow-hidden rounded-[2.5rem]">
            <img
              src={IMAGENS.faixa.src}
              alt={IMAGENS.faixa.alt}
              loading="lazy"
              className={`h-[360px] w-full object-cover md:h-[480px] ${IMAGENS.faixa.pos}`}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-foreground/90 via-foreground/40 to-transparent" aria-hidden="true" />
            <div className="absolute inset-x-0 bottom-0 p-7 md:p-12">
              <p className="max-w-2xl font-display text-2xl font-bold leading-tight text-background [text-wrap:balance] md:text-4xl">
                Já vendes. Falta mostrares isso de uma forma que o financiador consiga analisar e acompanhar.
              </p>
              <Button asChild size="lg" className="mt-6 rounded-full px-7">
                <a href="#lancamento" onClick={() => click('banner_lancamento')}>
                  Entrar na lista de espera <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
                </a>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* DADOS PÚBLICOS */}
      <section id="dados" className="bg-muted/40 py-20 md:py-28">
        <div className="mx-auto max-w-6xl px-5">
          <div className="max-w-3xl">
            <Titulo>Há capital e garantias para as PME. Falta prova.</Titulo>
            <p className="mt-5 max-w-2xl leading-relaxed text-muted-foreground">
              Bancos, IFC e FGC já estão a abrir espaço ao crédito às PME. O que muitas empresas não têm é um histórico
              que o financiador consiga validar. É isso que o Giro prepara.
            </p>
          </div>

          <div className="mt-12 grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
            <dl className="divide-y divide-border border-y border-border">
              {numeros.map((n) => (
                <div key={n.valor} className="grid items-baseline gap-2 py-6 sm:grid-cols-[200px_1fr] sm:gap-8">
                  <dt className="font-display text-3xl font-bold tabular-nums text-primary md:text-4xl">{n.valor}</dt>
                  <dd className="text-sm leading-relaxed text-muted-foreground">{n.texto}</dd>
                </div>
              ))}
            </dl>

            <ul className="space-y-6">
              {emMarcha.map((m) => (
                <li key={m.titulo} className="flex gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
                    <m.icon className="h-4 w-4 text-primary" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display font-bold">{m.titulo}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{m.texto}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <p className="mt-8 text-xs leading-relaxed text-muted-foreground/70">
            Fontes: IFC, via comunicado do Banco Millennium Atlântico; Expansão (FGC, Março de 2024; Aviso 10);
            BeCorporate (linha Diversifica Mais); Angonotícias / Jornal de Angola (Aviso 10/2024, Maio de 2026). A
            cobertura do FGC varia consoante o banco, o montante e a linha.
          </p>
        </div>
      </section>

      {/* DOCUMENTOS: checklist interativa */}
      <section id="documentos" className="py-20 md:py-28">
        <div className="mx-auto max-w-6xl px-5">
          <div className="max-w-3xl">
            <Titulo>Além do SAF-T, prepara o resto com tempo.</Titulo>
            <p className="mt-5 max-w-2xl leading-relaxed text-muted-foreground">
              O SAF-T prova o que vendes e a tua conformidade fiscal. O financiador ainda pode precisar de documentos da
              empresa. Marca o que já tens e vê quanto falta.
            </p>
          </div>

          <div className="mt-10 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Grupos de documentos">
            {documentos.map((g, i) => {
              const feitos = g.itens.filter((it) => marcados[`${g.grupo}:${it}`]).length;
              return (
                <button
                  key={g.grupo}
                  type="button"
                  role="tab"
                  aria-selected={docTab === i}
                  onClick={() => {
                    setDocTab(i);
                    click(`docs_${g.grupo}`);
                  }}
                  className={`flex shrink-0 items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-semibold transition-colors ${
                    docTab === i
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                  {g.grupo}
                  <span className="text-xs font-normal opacity-80 tabular-nums">{feitos}/{g.itens.length}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
            <div className="rounded-3xl border border-border bg-background p-6 md:p-8">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-display text-lg font-bold">{grupo.grupo}</h3>
                <span className="text-sm font-bold tabular-nums text-primary">{pctGrupo}%</span>
              </div>
              <div className="mt-3 h-1.5 w-full rounded-full bg-muted" role="progressbar" aria-valuenow={pctGrupo} aria-valuemin={0} aria-valuemax={100} aria-label={`Progresso em ${grupo.grupo}`}>
                <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${pctGrupo}%` }} />
              </div>
              <ul className="mt-5 space-y-2">
                {grupo.itens.map((item) => {
                  const chave = `${grupo.grupo}:${item}`;
                  const on = !!marcados[chave];
                  return (
                    <li key={item}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        onClick={() => setMarcados((m) => ({ ...m, [chave]: !m[chave] }))}
                        className="flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left text-sm leading-relaxed transition-colors hover:bg-muted/60"
                      >
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                            on ? 'border-primary bg-primary text-primary-foreground' : 'border-border'
                          }`}
                          aria-hidden="true"
                        >
                          {on && <Check className="h-3.5 w-3.5" />}
                        </span>
                        <span className={on ? 'text-muted-foreground line-through' : ''}>{item}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-4 text-xs text-muted-foreground/70">A tua marcação fica só neste ecrã e não é enviada a ninguém.</p>
            </div>

            <div className="self-start rounded-3xl border border-primary/30 bg-primary/5 p-6 md:p-8">
              <h3 className="font-display font-bold">O que o Giro já resolve</h3>
              <ul className="mt-4 space-y-3 text-sm leading-relaxed text-muted-foreground">
                {giroResolve.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <p className="mt-6 text-xs leading-relaxed text-muted-foreground/70">
            Lista de referência, com base nas listas públicas de documentos do BFA, do Banco Económico e do BAI. Cada
            financiador, incluindo as sociedades de microcrédito, define a sua própria lista e pode pedir outros
            documentos, por exemplo licenças e garantias no crédito ao investimento. Ao pedir a garantia do FGC, o banco
            envia a checklist própria do Fundo. Uma proforma não é um documento fiscal. Confirma sempre com o
            financiador. A decisão e o desembolso são sempre do financiador.
          </p>
        </div>
      </section>

      {/* PERFIS: carrossel */}
      <section id="perfis" className="bg-muted/40 py-20 md:py-28">
        <div className="mx-auto max-w-6xl px-5">
          <div className="max-w-2xl">
            <Titulo>Seja quem fores, tens lugar no Giro.</Titulo>
            <p className="mt-5 leading-relaxed text-muted-foreground">
              No lançamento, cada perfil terá o seu próprio espaço, só com os dados de que precisa.
            </p>
          </div>
        </div>
        <div className="mt-10 flex snap-x snap-mandatory gap-5 overflow-x-auto px-5 pb-4 md:px-[max(1.25rem,calc((100vw-72rem)/2+1.25rem))]">
          {PERFIS.map((p) => {
            const Icon = p.icon;
            return (
              <div
                key={p.id}
                className="w-[78%] shrink-0 snap-start rounded-3xl border border-border bg-background p-7 sm:w-[340px]"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10">
                  <Icon className="h-6 w-6 text-primary" aria-hidden="true" />
                </span>
                <p className="mt-6 font-display text-xl font-bold">{p.titulo}</p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{p.resumo}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* FAQ + BASE LEGAL */}
      <section id="faq" className="py-20 md:py-28">
        <div className="mx-auto max-w-3xl px-5">
          <Titulo className="text-center">Tudo o que precisas de saber.</Titulo>

          <div className="mx-auto mt-8 flex w-fit rounded-full border border-border p-1" role="tablist" aria-label="Perguntas ou base legal">
            {([
              ['faq', 'Perguntas frequentes'],
              ['legal', 'Base legal'],
            ] as const).map(([k, t]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={aba === k}
                onClick={() => setAba(k)}
                className={`rounded-full px-5 py-2 text-sm font-semibold transition-colors ${
                  aba === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div id="base-legal" className="mt-8 divide-y divide-border rounded-3xl border border-border bg-background">
            {aba === 'faq'
              ? faq.map((f) => (
                  <details key={f.p} className="group px-6 py-5" onToggle={() => click(`faq_${f.p}`)}>
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display font-semibold [&::-webkit-details-marker]:hidden">
                      {f.p}
                      <Plus className="h-5 w-5 shrink-0 text-primary transition-transform duration-200 group-open:rotate-45" aria-hidden="true" />
                    </summary>
                    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{f.r}</p>
                  </details>
                ))
              : baseLegal.map((b) => (
                  <details key={b.ref} className="group px-6 py-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden">
                      <span>
                        <span className="block text-xs font-medium text-primary">{b.ref}</span>
                        <span className="mt-1 block font-display font-semibold">{b.titulo}</span>
                      </span>
                      <Plus className="h-5 w-5 shrink-0 text-primary transition-transform duration-200 group-open:rotate-45" aria-hidden="true" />
                    </summary>
                    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{b.texto}</p>
                  </details>
                ))}
          </div>
          {aba === 'legal' && (
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground/70">
              Resumo informativo, sem valor de aconselhamento jurídico. Consulta o texto oficial de cada diploma.
            </p>
          )}
        </div>
      </section>

      {/* CTA + LISTA DE ESPERA */}
      <section id="lancamento" className="relative overflow-hidden bg-foreground py-20 text-background md:py-28">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
          <div>
            <Titulo>O teu histórico de faturação já vale crédito. Agora acompanha-o até ao fim.</Titulo>
            <p className="mt-5 max-w-md text-background/70">
              Deixa o teu e-mail e avisamos no dia do arranque, antes de abrirmos ao público.
            </p>
            <div className="mt-8 max-w-md">
              <WaitlistForm />
            </div>
            <Link
              to="/simulador"
              onClick={() => click('cta_final_simulador')}
              className="mt-7 inline-flex items-center gap-2 text-sm text-background/80 transition-colors hover:text-background"
            >
              <Calculator className="h-4 w-4 text-primary" aria-hidden="true" /> Ou experimenta o simulador
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="relative">
            <div className="overflow-hidden rounded-[2.5rem] rounded-tr-[6rem]">
              <img
                src={IMAGENS.final.src}
                alt={IMAGENS.final.alt}
                loading="lazy"
                className={`h-[340px] w-full object-cover md:h-[440px] ${IMAGENS.final.pos}`}
              />
            </div>
            <div className="absolute -bottom-5 -left-3 hidden items-center gap-2 rounded-2xl bg-background px-4 py-3 text-xs text-foreground shadow-xl md:flex">
              <Send className="h-4 w-4 text-primary" aria-hidden="true" />
              Partilhado só com o teu consentimento
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-background">
        <div className="mx-auto max-w-6xl px-5 py-14">
          <div className="grid gap-10 md:grid-cols-[1.3fr_1fr_1fr_1fr]">
            <div>
              <img src={logoGiro} alt="Giro" className="h-10 object-contain" />
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
                Originação de crédito para empresas angolanas, a partir de dados fiscais validados pelo SAF-T (AO).
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold">Produto</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
                <li><a href="#ciclo" className="transition-colors hover:text-foreground">O ciclo do dinheiro</a></li>
                <li><a href="#rede" className="transition-colors hover:text-foreground">A rede Giro</a></li>
                <li><a href="#dois-lados" className="transition-colors hover:text-foreground">Para quem financia</a></li>
                <li><a href="#documentos" className="transition-colors hover:text-foreground">Documentos</a></li>
                <li><Link to="/simulador" className="transition-colors hover:text-foreground">Simulador de crédito</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold">Confiança</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
                <li><a href="#dados" className="transition-colors hover:text-foreground">Dados públicos</a></li>
                <li><a href="#base-legal" onClick={() => setAba('legal')} className="transition-colors hover:text-foreground">Base legal</a></li>
                <li><a href="#faq" className="transition-colors hover:text-foreground">Perguntas frequentes</a></li>
                <li><Link to="/termos" className="transition-colors hover:text-foreground">Termos</Link></li>
                <li><Link to="/privacidade" className="transition-colors hover:text-foreground">Privacidade</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold">Contacto</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>Faktura Angola, Lda · NIF 5002964031<br />Luanda, Angola</span>
                </li>
                <li className="flex items-start gap-2">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <a href="mailto:geral@faktura.ao" className="transition-colors hover:text-foreground">geral@faktura.ao</a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-border pt-6 text-xs text-muted-foreground md:flex-row">
            <span>© {new Date().getFullYear()} Faktura Angola, Lda. Todos os direitos reservados.</span>
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              O Giro não é uma instituição financeira: preparamos o teu dossier para o apresentares a financiadores autorizados.
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}