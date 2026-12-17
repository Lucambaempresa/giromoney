import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { SimuladorCredito } from '@/components/credito/SimuladorCredito';
import { GuestCta } from '@/components/guest/GuestCta';
import { track } from '@/lib/track';
import { ReadingProgress } from '@/components/layout/ReadingProgress';
import logoAptusDark from '@/assets/aptus-logo-dark.png';
import logoAptusLight from '@/assets/aptus-logo-light.png';
import { ArrowLeft, Info, Plus, Calculator, Upload, FileCheck2, Send, Mail } from 'lucide-react';

const faq = [
  {
    pergunta: 'O score do simulador é o meu score real?',
    resposta:
      'Não. É uma estimativa feita com os números que introduzes. O score real só é calculado depois de enviares o teu SAF-T, que é validado segundo as regras da AGT.',
  },
  {
    pergunta: 'Preciso de criar conta para simular?',
    resposta:
      'Não. Podes simular em modo visitante. A conta serve para enviares o SAF-T, receberes o score real e preparares o teu pedido de capital de giro.',
  },
  {
    pergunta: 'A Aptus aprova o crédito?',
    resposta:
      'Não. A Aptus prepara o teu dossier para o apresentares a financiadores autorizados, como sociedades de microcrédito e bancos. O financiador avalia, decide e desembolsa. A Aptus não guarda nem movimenta dinheiro.',
  },
  {
    pergunta: 'Sou obrigado a comprar dentro da Rede Aptus?',
    resposta:
      'Não. A escolha é tua. Cada financiador define o que aceita para cada caminho de compra.',
  },
  {
    pergunta: 'Que documentos vou precisar além do SAF-T?',
    resposta:
      'O financiador pode pedir também documentos da empresa, como certidões fiscais e de registo comercial, e as proformas do que vais comprar. Temos uma lista de referência na página inicial.',
    link: { href: '/#documentos', texto: 'Ver a lista de documentos' },
  },
];

const depois = [
  { icon: Calculator, t: 'Simulas', d: 'Sem conta, com os teus números.' },
  { icon: Upload, t: 'Envias o SAF-T', d: 'Validado segundo as regras da AGT.' },
  { icon: FileCheck2, t: 'Recebes o score real', d: 'Mais o dossier pronto a enviar.' },
  { icon: Send, t: 'Escolhes quem recebe', d: 'E acompanhas o dinheiro até ao reembolso.' },
];

export default function Simulador() {
  const click = (label: string) => track({ event: 'click', section: 'simulador', label });

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Simulador de crédito · Aptus';
    return () => {
      document.title = prevTitle;
    };
  }, []);

  return (
    <div className="animate-page-enter min-h-screen bg-background text-foreground antialiased">
      <ReadingProgress />
      <a
        href="#simulador"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Saltar para o simulador
      </a>

      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link
            to="/"
            className="shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            aria-label="Aptus, página inicial"
          >
            <img src={logoAptusLight} alt="Aptus" className="h-8 w-auto object-contain sm:h-9" />
          </Link>
          <nav aria-label="Navegação principal" className="flex items-center gap-2 sm:gap-4">
            <Link to="/explorar" onClick={() => click('header_visitante')} className="hidden rounded-md px-4 py-2 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex">
              Modo visitante
            </Link>
            <Button asChild variant="ghost" size="sm">
              <Link to="/login" onClick={() => click('header_entrar')}>Entrar</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/registar" onClick={() => click('header_criar_conta')}>Criar conta</Link>
            </Button>
          </nav>
        </div>
      </header>

      <main id="simulador">
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:py-24">
          <div className="space-y-6">
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-md text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Voltar
            </Link>
            <p className="text-sm font-semibold text-primary-ink">Simulador Aptus</p>
            <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              Vê quanto capital de giro o teu negócio pode pedir.
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">
              Introduz os teus números de faturação e vê uma estimativa do score, do limite de capital de giro e da prestação aproximada.
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-foreground p-6 text-background sm:p-8">
            <p className="font-display text-lg font-semibold">Depois da simulação</p>
            <ol className="mt-5 space-y-5">
              {depois.map(({ icon: Icon, t, d }, i) => (
                <li key={t} className="flex items-start gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-medium">
                      <span className="sr-only">Passo {i + 1}. </span>
                      {t}
                    </p>
                    <p className="mt-0.5 text-sm text-background/70">{d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="bg-muted/40 px-4 py-14 sm:px-6 sm:py-20">
          <div className="mx-auto max-w-6xl">
            <div
              role="note"
              className="mb-8 flex items-start gap-3 rounded-2xl border border-primary/30 bg-background p-4 text-sm leading-relaxed text-muted-foreground md:p-5"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary-ink dark:text-primary-ink" aria-hidden="true" />
              <p>
                <strong className="text-foreground">Resultado indicativo.</strong> Não é uma oferta nem uma aprovação de crédito.
                As condições, a decisão e o desembolso são do financiador, e a Aptus não é uma instituição financeira.
              </p>
            </div>

            <SimuladorCredito persistGuest />

            <div className="mt-8">
              <GuestCta />
            </div>
          </div>
        </section>

        <section aria-labelledby="faq-titulo" className="px-4 py-14 sm:px-6 sm:py-20">
          <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="text-sm font-semibold text-primary-ink">Sem confusões</p>
              <h2 id="faq-titulo" className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                Perguntas frequentes
              </h2>
            </div>
            <div className="space-y-3">
              {faq.map((f) => (
                <details key={f.pergunta} className="group rounded-2xl border border-border bg-background p-5" onToggle={() => click(`faq_${f.pergunta}`)}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                    {f.pergunta}
                    <Plus className="h-5 w-5 shrink-0 text-primary-ink transition-transform duration-200 group-open:rotate-45 dark:text-primary-ink" aria-hidden="true" />
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{f.resposta}</p>
                  {f.link && (
                    <a href={f.link.href} onClick={() => click('faq_documentos')} className="mt-3 inline-block text-sm font-medium text-primary-ink hover:underline dark:text-primary-ink">
                      {f.link.texto}
                    </a>
                  )}
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-foreground px-4 py-10 text-background sm:px-6 sm:py-14">
        <div className="mx-auto max-w-6xl">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.4fr_0.8fr_0.8fr_1fr] lg:gap-10">
            <div>
              <Link to="/" className="inline-flex items-center gap-3 rounded-xl font-display text-xl font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-foreground">
                <img src={logoAptusDark} alt="Aptus" className="h-10 w-auto object-contain" />
              </Link>
              <p className="mt-4 max-w-xs text-sm font-medium leading-relaxed text-background/90">
                Apta para crescer.
              </p>
            </div>
            <nav aria-label="Explorar a Aptus" className="space-y-3">
              <h2 className="text-sm font-semibold">Explorar</h2>
              <Link to="/" className="block w-fit rounded-sm text-sm text-background/70 hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Página inicial</Link>
              <Link to="/explorar" className="block w-fit rounded-sm text-sm text-background/70 hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Explorar</Link>
              <Link to="/simulador" className="block w-fit rounded-sm text-sm text-background/70 hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Simulador</Link>
            </nav>
            <nav aria-label="Informação legal" className="space-y-3">
              <h2 className="text-sm font-semibold">Informação legal</h2>
              <Link to="/termos" className="block w-fit rounded-sm text-sm text-background/70 hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Termos de utilização</Link>
              <Link to="/privacidade" className="block w-fit rounded-sm text-sm text-background/70 hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Política de privacidade</Link>
            </nav>
            <div className="space-y-3">
              <h2 className="text-sm font-semibold">Fala connosco</h2>
              <a href="mailto:geral@faktura.ao" className="inline-flex items-center gap-2 rounded-sm text-sm text-background/70 hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Mail className="h-4 w-4" aria-hidden="true" />
                geral@faktura.ao
              </a>
            </div>
          </div>
          <div className="mt-8 border-t border-background/15 pt-5 text-xs text-background/55">
            <p>© {new Date().getFullYear()} Aptus. Todos os direitos reservados.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}