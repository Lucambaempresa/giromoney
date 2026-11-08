import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { SimuladorCredito } from '@/components/credito/SimuladorCredito';
import { GuestCta } from '@/components/guest/GuestCta';
import { track } from '@/lib/track';
import logoGiro from '@/assets/giro-logo-light.svg';
import { ArrowLeft, Info, Plus, Calculator, Upload, FileCheck2, Send } from 'lucide-react';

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
    pergunta: 'O Giro aprova o crédito?',
    resposta:
      'Não. O Giro prepara o teu dossier para o apresentares a financiadores autorizados, como sociedades de microcrédito e bancos. O financiador avalia, decide e desembolsa. O Giro não guarda nem movimenta dinheiro.',
  },
  {
    pergunta: 'Sou obrigado a comprar dentro da rede Giro?',
    resposta:
      'Não. Comprar a fornecedores da rede Giro é mais rápido, porque já estão verificados, mas a escolha é tua. Cada financiador define o que aceita em cada caminho de compra.',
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
    document.title = 'Simulador de crédito · Giro';
    return () => {
      document.title = prevTitle;
    };
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground antialiased">
      <a
        href="#simulador"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Saltar para o simulador
      </a>

      {/* Navegação flutuante */}
      <div className="sticky top-3 z-40 px-3">
        <header className="mx-auto flex h-14 max-w-5xl items-center justify-between rounded-full border border-border/70 bg-background/80 pl-5 pr-2 shadow-lg backdrop-blur-md">
          <Link to="/" className="flex items-center" aria-label="Giro, página inicial">
            <img src={logoGiro} alt="Giro" className="h-8 object-contain" />
          </Link>
          <nav className="flex items-center gap-1.5" aria-label="Acesso">
            <Button asChild variant="ghost" size="sm" className="hidden rounded-full sm:inline-flex">
              <Link to="/login" onClick={() => click('header_entrar')}>Entrar</Link>
            </Button>
            <Button asChild variant="ghost" size="sm" className="hidden rounded-full sm:inline-flex">
              <Link to="/explorar" onClick={() => click('header_visitante')}>Modo visitante</Link>
            </Button>
            <Button asChild size="sm" className="rounded-full px-5">
              <Link to="/registar" onClick={() => click('header_criar_conta')}>Criar conta</Link>
            </Button>
          </nav>
        </header>
      </div>

      <main id="simulador" className="mx-auto max-w-6xl space-y-12 px-5 py-10 md:py-14">
        <div className="grid items-start gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14">
          <div>
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Voltar
            </Link>
            <h1 className="mt-6 font-display text-4xl font-bold leading-[1.05] tracking-tight [text-wrap:balance] md:text-6xl">
              Vê quanto capital de giro o teu negócio pode pedir.
            </h1>
            <p className="mt-5 max-w-xl leading-relaxed text-muted-foreground">
              Introduz os teus números de faturação e vê, em segundos, o score estimado, o limite de capital de giro
              recomendado e a prestação aproximada.
            </p>
          </div>

          <div className="rounded-3xl bg-foreground p-7 text-background md:p-8">
            <p className="font-display text-lg font-bold">Depois da simulação</p>
            <ol className="mt-5 space-y-5">
              {depois.map(({ icon: Icon, t, d }, i) => (
                <li key={t} className="flex items-start gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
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
        </div>

        {/* Aviso de resultado indicativo */}
        <div
          role="note"
          className="flex items-start gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm leading-relaxed text-muted-foreground md:p-5"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <p>
            <strong className="text-foreground">Resultado indicativo.</strong> Não é uma oferta nem uma aprovação de
            crédito. As condições, a decisão e o desembolso são do financiador, e o Giro não é uma instituição
            financeira.
          </p>
        </div>

        <SimuladorCredito persistGuest />

        <GuestCta />

        {/* Perguntas frequentes */}
        <section aria-labelledby="faq-titulo" className="max-w-3xl">
          <h2 id="faq-titulo" className="font-display text-2xl font-bold tracking-tight md:text-3xl">
            Perguntas frequentes
          </h2>
          <div className="mt-6 divide-y divide-border rounded-3xl border border-border">
            {faq.map((f) => (
              <details key={f.pergunta} className="group px-6 py-5" onToggle={() => click(`faq_${f.pergunta}`)}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display font-semibold [&::-webkit-details-marker]:hidden">
                  {f.pergunta}
                  <Plus
                    className="h-5 w-5 shrink-0 text-primary transition-transform duration-200 group-open:rotate-45"
                    aria-hidden="true"
                  />
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{f.resposta}</p>
                {f.link && (
                  <a
                    href={f.link.href}
                    onClick={() => click('faq_documentos')}
                    className="mt-3 inline-block text-sm font-medium text-primary hover:underline"
                  >
                    {f.link.texto}
                  </a>
                )}
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border/60">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 py-8 text-xs text-muted-foreground md:flex-row">
          <span>© {new Date().getFullYear()} Faktura Angola, (SU) Lda. Todos os direitos reservados.</span>
          <span className="flex gap-4">
            <Link to="/termos" className="transition-colors hover:text-foreground">Termos</Link>
            <Link to="/privacidade" className="transition-colors hover:text-foreground">Privacidade</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}