import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ArrowRight, Check, FileCheck2, Landmark, Menu, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { WaitlistForm } from '@/components/landing/WaitlistForm';
import { ReadingProgress } from '@/components/layout/ReadingProgress';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { track } from '@/lib/track';
import logoAptus from '@/assets/aptus-logo-light.png';
import heroBusiness from '@/assets/hero-business.jpg';

const clickLanding = (label: string) => track({ event: 'click', section: 'landing', label });

/* ───────────── Animações (só nesta página) ─────────────
   A fonte Jost vem do index.css, igual ao resto da plataforma. */
const ESTILOS = `
.ap-brand { font-family: 'Jost', Futura, system-ui, sans-serif; letter-spacing: -0.02em; }
@keyframes ap-up { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }
@keyframes ap-draw { to { stroke-dashoffset: 0; } }
@keyframes ap-line { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes ap-word-in { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
.ap-in { opacity: 0; animation: ap-up .8s cubic-bezier(.2,.7,.2,1) forwards; animation-delay: var(--d, 0s); }
.ap-word { display: inline-block; opacity: 0; animation: ap-word-in .55s cubic-bezier(.2,.7,.2,1) forwards; animation-delay: var(--d, 0s); }
.ap-check { stroke-dasharray: 24; stroke-dashoffset: 24; animation: ap-draw .5s ease-out forwards; animation-delay: var(--d, 0s); }
.ap-underline { transform-origin: left; transform: scaleX(0); animation: ap-line .8s cubic-bezier(.2,.7,.2,1) .9s forwards; }
.ap-reveal { opacity: 0; transform: translateY(18px); transition: opacity .8s cubic-bezier(.2,.7,.2,1), transform .8s cubic-bezier(.2,.7,.2,1); transition-delay: var(--d, 0s); }
.ap-reveal.is-in { opacity: 1; transform: none; }
@media (prefers-reduced-motion: reduce) {
  .ap-in, .ap-word, .ap-underline { animation: none; opacity: 1; transform: none; }
  .ap-check { animation: none; stroke-dashoffset: 0; }
  .ap-reveal { opacity: 1; transform: none; transition: none; }
}
`;

const TINTA = 'bg-[hsl(var(--sidebar-background))] text-white';
const CONTENTOR = 'mx-auto max-w-6xl px-4 sm:px-6';
const BOTAO_PRIMARIO = 'bg-primary text-primary-foreground hover:bg-primary-hover';

const atrasoCss = (s: number) => ({ ['--d' as string]: `${s}s` });

function useVisivel<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [visivel, setVisivel] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisivel(true);
      return;
    }
    if (typeof IntersectionObserver === 'undefined') { setVisivel(true); return; }
    const obs = new IntersectionObserver(([entrada]) => {
      if (entrada.isIntersecting) { setVisivel(true); obs.disconnect(); }
    }, { threshold: 0.15 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return { ref, visivel };
}

function Revelar({ children, atraso = 0, className = '' }: { children: ReactNode; atraso?: number; className?: string }) {
  const { ref, visivel } = useVisivel<HTMLDivElement>();
  return (
    <div ref={ref} style={atrasoCss(atraso)} className={`ap-reveal ${visivel ? 'is-in' : ''} ${className}`}>
      {children}
    </div>
  );
}

/* Etiqueta com o traço dourado, a assinatura que se repete em todas as secções */
const Etiqueta = ({ children, escura = false }: { children: ReactNode; escura?: boolean }) => (
  <p className={`flex items-center gap-3 text-sm font-semibold ${escura ? 'text-primary' : 'text-primary-ink'}`}>
    <span aria-hidden="true" className="h-[3px] w-6 rounded-full bg-primary" />
    {children}
  </p>
);

/* ───────────── Cabeçalho ───────────── */
const LIGACOES = [
  { href: '#como-funciona', texto: 'Como funciona' },
  { href: '#principios', texto: 'Princípios' },
  { href: '#perguntas', texto: 'Perguntas' },
];

function Cabecalho() {
  const [rolou, setRolou] = useState(false);
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    const aoRolar = () => setRolou(window.scrollY > 8);
    aoRolar();
    window.addEventListener('scroll', aoRolar, { passive: true });
    return () => window.removeEventListener('scroll', aoRolar);
  }, []);

  return (
    <header className={`sticky top-0 z-50 bg-white/95 backdrop-blur transition-shadow ${rolou || aberto ? 'shadow-[0_1px_0_0_hsl(var(--border))]' : ''}`}>
      <div className={`${CONTENTOR} flex h-16 items-center justify-between`}>
        <Link to="/" aria-label="Aptus, página inicial" className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
          <img src={logoAptus} alt="Aptus" className="h-9 w-auto object-contain" />
        </Link>
        <nav aria-label="Principal" className="hidden items-center gap-8 md:flex">
          {LIGACOES.map(l => (
            <a key={l.href} href={l.href} className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">{l.texto}</a>
          ))}
        </nav>
        <div className="flex items-center gap-1 sm:gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link to="/login" onClick={() => clickLanding('header_entrar')}>Entrar</Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/registar" onClick={() => clickLanding('header_registar')}>Criar conta</Link>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-expanded={aberto}
            aria-controls="menu-movel"
            aria-label={aberto ? 'Fechar menu' : 'Abrir menu'}
            onClick={() => setAberto(v => !v)}
          >
            {aberto ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </Button>
        </div>
      </div>
      {aberto && (
        <nav id="menu-movel" aria-label="Menu" className={`${CONTENTOR} flex flex-col pb-3 md:hidden`}>
          {LIGACOES.map(l => (
            <a key={l.href} href={l.href} onClick={() => setAberto(false)} className="border-t border-border py-3 text-sm font-medium">{l.texto}</a>
          ))}
        </nav>
      )}
    </header>
  );
}

/* ───────────── 1.ª secção ───────────── */
const PECAS = ['Ficheiro SAF-T', 'Extractos bancários', 'Documentos da empresa'];

/* Ilustração do "pedido": o objecto que a marca entrega */
function Dossier() {
  return (
    <div className="ap-in relative mx-4 -mt-24 rounded-2xl bg-white p-5 shadow-[0_24px_60px_-20px_rgba(21,18,12,0.18)] ring-1 ring-black/5 sm:mx-8 lg:absolute lg:-left-12 lg:bottom-8 lg:mx-0 lg:mt-0 lg:w-80" style={atrasoCss(0.6)}>
      <div className="flex items-baseline justify-between gap-4">
        <p className="ap-brand text-base font-semibold">Pedido de crédito</p>
        <span className="text-xs text-muted-foreground">Exemplo</span>
      </div>
      <ul className="mt-3 divide-y divide-border border-y border-border">
        {PECAS.map((peca, i) => (
          <li key={peca} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            {peca}
            <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="hsl(var(--primary-ink))" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path className="ap-check" style={atrasoCss(1.1 + i * 0.35)} d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </li>
        ))}
      </ul>
      <p className="mt-4 flex items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">
        <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
        Pronto para análise
      </p>
    </div>
  );
}

function Principal() {
  return (
    <section className={`${CONTENTOR} grid items-center gap-10 pb-20 pt-10 sm:pt-16 lg:grid-cols-[1.1fr_0.9fr] lg:gap-20 lg:pb-28`}>
      <div>
        <div className="ap-in" style={atrasoCss(0)}>
          <Etiqueta>Capital de giro para PME</Etiqueta>
        </div>
        <h1 className="ap-brand mt-5 text-4xl font-semibold leading-[1.05] sm:text-5xl lg:text-6xl">
          <span className="ap-word" style={atrasoCss(0)}>Prova</span>{' '}
          <span className="ap-word" style={atrasoCss(0.07)}>o</span>{' '}
          <span className="ap-word" style={atrasoCss(0.14)}>que</span>{' '}
          <span className="ap-word" style={atrasoCss(0.21)}>a</span>{' '}
          <span className="ap-word" style={atrasoCss(0.28)}>tua</span>{' '}
          <span className="ap-word" style={atrasoCss(0.35)}>empresa</span>{' '}
          <span className="relative inline-block">
            <span className="ap-word" style={atrasoCss(0.42)}>vale.</span>
            <span aria-hidden="true" className="ap-underline absolute -bottom-1 left-0 h-2 w-full rounded-full bg-primary" />
          </span>
        </h1>
        <p className="ap-in mt-7 max-w-lg text-lg leading-relaxed text-muted-foreground" style={atrasoCss(0.25)}>
          A Aptus transforma a tua facturação num pedido de crédito pronto a analisar. O financiador decide.
        </p>
        <div className="ap-in mt-8 flex flex-wrap items-center gap-3" style={atrasoCss(0.4)}>
          <Button asChild size="lg" className="group px-7">
            <Link to="/registar" onClick={() => clickLanding('hero_registar')}>
              Criar conta
              <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="px-5">
            <a href="#como-funciona" onClick={() => clickLanding('hero_como_funciona')}>Ver como funciona</a>
          </Button>
        </div>
        <p className="ap-in mt-8 text-xs text-muted-foreground" style={atrasoCss(0.55)}>
          A Aptus não concede crédito nem movimenta dinheiro.
        </p>
      </div>

      <div className="relative">
        <div className="overflow-hidden rounded-2xl bg-muted">
          <img src={heroBusiness} alt="Empresária a gerir o seu negócio" className="aspect-[4/5] w-full object-cover" />
        </div>
        <Dossier />
      </div>
    </section>
  );
}

/* ───────────── Como funciona ───────────── */
const PASSOS = [
  { quem: 'Tu', icone: Upload, titulo: 'Envias os teus dados', texto: 'Ficheiro SAF-T, extractos bancários e documentos da empresa.' },
  { quem: 'Aptus', icone: FileCheck2, titulo: 'A Aptus prepara a prova', texto: 'Organizamos a actividade do teu negócio num pedido claro e verificável.' },
  { quem: 'Financiador', icone: Landmark, titulo: 'O financiador decide', texto: 'Analisa o pedido e, se aprovar, faz o desembolso.' },
];

function ComoFunciona() {
  return (
    <section id="como-funciona" className="scroll-mt-20 bg-muted/60 py-20 sm:py-28">
      <div className={CONTENTOR}>
        <Revelar>
          <Etiqueta>Como funciona</Etiqueta>
          <h2 className="ap-brand mt-4 max-w-xl text-3xl font-semibold sm:text-4xl">Três passos, cada um com o seu papel.</h2>
        </Revelar>

        <ol className="mt-12 grid gap-4 md:grid-cols-3">
          {PASSOS.map((passo, i) => {
            const Icone = passo.icone;
            return (
              <li key={passo.titulo}>
                <Revelar atraso={i * 0.08} className="flex h-full flex-col rounded-2xl border border-border bg-white p-6 sm:p-7">
                  <div className="flex items-center justify-between">
                    <span className="ap-brand text-4xl font-semibold text-primary-ink/25" aria-hidden="true">{i + 1}</span>
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/15">
                      <Icone className="h-5 w-5 text-primary-ink" aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-10 text-sm font-semibold text-primary-ink">{passo.quem}</p>
                  <h3 className="ap-brand mt-1 text-xl font-semibold">{passo.titulo}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{passo.texto}</p>
                </Revelar>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/* ───────────── Princípios ───────────── */
const PRINCIPIOS = [
  { titulo: 'O negócio já fala', texto: 'A tua facturação conta a história da empresa melhor do que qualquer promessa.' },
  { titulo: 'Prova antes de promessa', texto: 'Cada pedido chega ao financiador com factos, não com adjectivos.' },
  { titulo: 'O dado é da empresa', texto: 'Só partilhamos com o financiador que escolheres e com o teu consentimento.' },
];

function Principios() {
  return (
    <section id="principios" className={`relative z-10 -mt-8 scroll-mt-16 rounded-t-[2rem] py-20 sm:py-28 ${TINTA}`}>
      <div className={CONTENTOR}>
        <Revelar>
          <Etiqueta escura>Princípios</Etiqueta>
          <h2 className="ap-brand mt-5 text-4xl font-semibold leading-[1.08] sm:text-5xl lg:text-6xl">
            A Aptus não empresta. <span className="text-primary">Prova.</span>
          </h2>
          <p className="mt-6 max-w-xl leading-relaxed text-white/70">
            Somos neutros: não somos uma instituição financeira, não compramos facturas e não garantimos aprovação.
          </p>
        </Revelar>

        <ul className="mt-14 grid gap-8 md:grid-cols-3">
          {PRINCIPIOS.map((p, i) => (
            <li key={p.titulo}>
              <Revelar atraso={i * 0.08} className="h-full border-t border-white/20 pt-6">
                <h3 className="ap-brand text-xl font-semibold">{p.titulo}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/70">{p.texto}</p>
              </Revelar>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ───────────── Rede Aptus (só aparece se houver parceiros) ───────────── */
interface ParceiroLanding {
  id: string;
  partner_type: 'empresa' | 'fornecedor' | 'financiador';
  display_name: string;
  logo_url: string;
}

type LandingPublicSchema = Database & {
  public: Database['public'] & {
    Views: Database['public']['Views'] & {
      landing_partners_public: { Row: ParceiroLanding; Relationships: [] };
    };
  };
};

const tipoParceiro: Record<ParceiroLanding['partner_type'], string> = {
  empresa: 'Empresa',
  fornecedor: 'Fornecedor da Rede Aptus',
  financiador: 'Financiador',
};

function CartaoParceiro({ parceiro }: { parceiro: ParceiroLanding }) {
  const iniciais = parceiro.display_name.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  return (
    <div
      role="listitem"
      aria-label={`${parceiro.display_name}, ${tipoParceiro[parceiro.partner_type]}`}
      className="flex w-60 shrink-0 items-center gap-3 rounded-xl border border-border bg-white p-4"
    >
      <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted/50 text-sm font-semibold text-primary-ink">
        <span aria-hidden="true">{iniciais || 'A'}</span>
        <img
          src={parceiro.logo_url}
          alt=""
          aria-hidden="true"
          loading="lazy"
          className="absolute inset-0 h-full w-full bg-white object-contain p-1"
          onError={e => { e.currentTarget.hidden = true; }}
        />
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{parceiro.display_name}</p>
        <p className="truncate text-xs text-muted-foreground">{tipoParceiro[parceiro.partner_type]}</p>
      </div>
    </div>
  );
}

function RedeAptus() {
  const { data: parceiros = [] } = useQuery({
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

  if (parceiros.length === 0) return null;

  return (
    <section id="rede-aptus" aria-labelledby="parceiros-aptus" className="scroll-mt-20 overflow-hidden border-b border-border py-16 sm:py-20">
      <div className={CONTENTOR}>
        <Revelar className="mb-8">
          <Etiqueta>Rede Aptus</Etiqueta>
          <h2 id="parceiros-aptus" className="ap-brand mt-4 text-3xl font-semibold">Quem já está connosco</h2>
        </Revelar>
        <div
          role="list"
          aria-label="Empresas, fornecedores e financiadores"
          tabIndex={0}
          className="giro-partners-viewport overflow-hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <div className="giro-partners-track flex w-max py-2">
            <div className="flex gap-4 pr-4">
              {parceiros.map(p => <CartaoParceiro key={p.id} parceiro={p} />)}
            </div>
            <div className="giro-partners-clone flex gap-4 pr-4" aria-hidden="true">
              {parceiros.map(p => <CartaoParceiro key={`clone-${p.id}`} parceiro={p} />)}
            </div>
          </div>
        </div>
        <p className="mt-5 text-xs text-muted-foreground">
          A presença na rede não representa recomendação nem garantia da Aptus.
        </p>
      </div>
    </section>
  );
}

/* ───────────── Perguntas ───────────── */
const PERGUNTAS = [
  { p: 'A Aptus concede financiamento?', r: 'Não. A Aptus prepara e apresenta a prova. O financiador analisa o pedido, decide e, se aprovar, faz o desembolso.' },
  { p: 'A Aptus compra ou antecipa as minhas facturas?', r: 'Não. A Aptus não compra facturas nem antecipa recebíveis.' },
  { p: 'Quem vê os meus dados?', r: 'Os dados são da tua empresa. Só são partilhados com o financiador que escolheres, com o teu consentimento e para o pedido em causa.' },
  { p: 'Tenho de comprar a um fornecedor da Rede Aptus?', r: 'Não. A Rede Aptus é opcional. O financiador define o caminho possível para a compra.' },
];

function Perguntas() {
  return (
    <section id="perguntas" className={`${CONTENTOR} scroll-mt-20 grid gap-10 py-20 sm:py-28 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20`}>
      <Revelar>
        <Etiqueta>Perguntas</Etiqueta>
        <h2 className="ap-brand mt-4 text-3xl font-semibold sm:text-4xl">Sem confusões</h2>
        <p className="mt-4 text-sm text-muted-foreground">
          Outra dúvida? Escreve para{' '}
          <a href="mailto:geral@faktura.ao" className="font-medium text-primary-ink underline underline-offset-4">geral@faktura.ao</a>.
        </p>
      </Revelar>
      <Revelar atraso={0.1}>
        <Accordion type="single" collapsible className="divide-y divide-border border-y border-border">
          {PERGUNTAS.map((item, i) => (
            <AccordionItem key={item.p} value={`p-${i}`} className="border-b-0">
              <AccordionTrigger className="py-6 text-left text-base font-semibold hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {item.p}
              </AccordionTrigger>
              <AccordionContent className="pb-6 leading-relaxed text-muted-foreground">{item.r}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Revelar>
    </section>
  );
}

/* ───────────── Chamada final ───────────── */
function ChamadaFinal() {
  return (
    <section id="lancamento" className={`${CONTENTOR} scroll-mt-20 pb-20 sm:pb-28`}>
      <Revelar className={`grid grid-cols-[minmax(0,1fr)] gap-10 rounded-2xl p-6 sm:p-14 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:items-center ${TINTA}`}>
        <div>
          <h2 className="ap-brand text-3xl font-semibold sm:text-5xl">Apta para crescer.</h2>
          <p className="mt-4 max-w-md text-white/70">Começa por organizar o teu negócio.</p>
          <Button asChild size="lg" className={`mt-8 px-8 ${BOTAO_PRIMARIO}`}>
            <Link to="/registar" onClick={() => clickLanding('cta_final_registar')}>Criar conta</Link>
          </Button>
        </div>
        <div className="min-w-0 rounded-2xl bg-white p-5 text-foreground sm:p-6">
          <p className="mb-3 text-sm font-semibold">Ou recebe novidades por e-mail</p>
          <WaitlistForm />
        </div>
      </Revelar>
    </section>
  );
}

/* ───────────── Rodapé ───────────── */
function Rodape() {
  const lig = 'text-sm text-muted-foreground transition-colors hover:text-foreground';
  return (
    <footer className="border-t border-border py-12">
      <div className={`${CONTENTOR} flex flex-col gap-8 md:flex-row md:items-start md:justify-between`}>
        <div className="max-w-sm">
          <img src={logoAptus} alt="Aptus" className="h-8 w-auto object-contain" />
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            A Aptus prepara e apresenta a prova. Não concede crédito, não decide nem movimenta dinheiro. A decisão e o desembolso cabem ao financiador.
          </p>
        </div>
        <nav aria-label="Rodapé" className="flex flex-wrap gap-x-8 gap-y-3">
          <Link to="/simulador" className={lig}>Simulador</Link>
          <Link to="/termos" className={lig}>Termos</Link>
          <Link to="/privacidade" className={lig}>Privacidade</Link>
          <a href="mailto:geral@faktura.ao" className={lig}>geral@faktura.ao</a>
        </nav>
      </div>
      <p className={`${CONTENTOR} mt-8 text-xs text-muted-foreground`}>© {new Date().getFullYear()} Aptus. Todos os direitos reservados.</p>
    </footer>
  );
}

/* ───────────── Página ───────────── */
export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-foreground">
      <style>{ESTILOS}</style>
      <ReadingProgress />
      <Cabecalho />
      <main>
        <Principal />
        <ComoFunciona />
        <Principios />
        <RedeAptus />
        <Perguntas />
        <ChamadaFinal />
      </main>
      <Rodape />
    </div>
  );
}