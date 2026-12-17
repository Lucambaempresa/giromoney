import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Anel } from '@/components/brand/Anel';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { useEmpresa, useSaftUploads, usePedidosCredito } from '@/hooks/useCredito';
import { calcularScore, classeLabel } from '@/lib/credit-score';
import type { SaftMonth } from '@/lib/saft-parse';
import {
  Upload, TrendingUp, TrendingDown, Banknote, Building2, CalendarRange, ArrowRight,
  AlertCircle, FileCheck2, CheckCircle2, Circle, Info, Lightbulb, Send, Landmark,
  ShieldCheck, ClipboardList,
} from 'lucide-react';

const kz = (v: number) =>
  new Intl.NumberFormat('pt-AO', { style: 'currency', currency: 'AOA', maximumFractionDigits: 0 }).format(v || 0);

/* Anel do score, de 0 a 1000 */
function ScoreRing({ valor }: { valor: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const pct = Math.min(1, Math.max(0, valor / 1000));
  return (
    <div className="relative h-36 w-36 shrink-0" role="img" aria-label={`Estimativa de pontuação Aptus: ${valor} de 1000`}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90 text-primary-ink" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="10" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          className="transition-all duration-700"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-4xl font-semibold tabular-nums leading-none">{valor}</span>
        <span className="mt-1 text-xs text-muted-foreground">/ 1000</span>
      </div>
    </div>
  );
}

/* Sugestão para cada componente do score, só aparece quando está abaixo de 60% */
const dicas: Record<string, string> = {
  volume: 'Um volume de faturação mais alto, registado no SAF-T, aumenta este ponto.',
  consistencia: 'Vendas mais estáveis de mês para mês melhoram a consistência.',
  crescimento: 'Um crescimento positivo nos meses mais recentes melhora este ponto.',
  historico: 'Envia mais meses de SAF-T para ampliar o histórico analisado.',
  conformidade: 'Mantém os ficheiros SAF-T validados e as obrigações fiscais em dia.',
};

export default function Dashboard() {
  const { data: empresa } = useEmpresa();
  const { data: uploads = [], isLoading } = useSaftUploads();
  const { data: pedidos = [] } = usePedidosCredito();

  const validados = useMemo(() => uploads.filter(upload => upload.estado === 'validado'), [uploads]);
  const porRever = uploads.length - validados.length;

  const meses = useMemo<SaftMonth[]>(() => {
    const map = new Map<string, SaftMonth>();
    for (const u of validados) {
      for (const m of u.vendas_por_mes ?? []) {
        const cur = map.get(m.mes) ?? { mes: m.mes, total: 0, documentos: 0 };
        cur.total += m.total;
        cur.documentos += m.documentos;
        map.set(m.mes, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.mes.localeCompare(b.mes));
  }, [validados]);

  const score = useMemo(() => calcularScore(meses), [meses]);
  const temDados = meses.length > 0;
  const maxMes = Math.max(1, ...meses.map(m => m.total));
  const picoMes = useMemo(
    () => meses.reduce<SaftMonth | null>((best, m) => (!best || m.total > best.total ? m : best), null),
    [meses],
  );
  const valeMes = useMemo(
    () => (meses.length > 1 ? meses.reduce<SaftMonth | null>((best, m) => (!best || m.total < best.total ? m : best), null) : null),
    [meses],
  );
  // Mostra no máximo ~12 etiquetas no gráfico, mesmo com muitos meses
  const passoEtiqueta = Math.max(1, Math.ceil(meses.length / 12));

  const breakdownItems = [
    { chave: 'volume', label: 'Volume de faturação', valor: score.breakdown.volume, max: 30 },
    { chave: 'consistencia', label: 'Consistência mensal', valor: score.breakdown.consistencia, max: 25 },
    { chave: 'crescimento', label: 'Crescimento', valor: score.breakdown.crescimento, max: 20 },
    { chave: 'historico', label: 'Histórico enviado', valor: score.breakdown.historico, max: 15 },
    { chave: 'conformidade', label: 'Conformidade fiscal', valor: score.breakdown.conformidade, max: 10 },
  ];
  const aMelhorar = breakdownItems
    .filter(i => i.valor / i.max < 0.6)
    .sort((a, b) => a.valor / a.max - b.valor / b.max)
    .slice(0, 2);

  const temPedidos = pedidos.length > 0;
  const historicoLongo = meses.length >= 12;

  /* Prontidão do dossier: só conta o que o Giro consegue verificar */
  const prontidao = [
    { label: 'Registar a empresa', feito: !!empresa, to: '/empresa', nota: 'O NIF serve para validar os ficheiros.' },
    { label: 'Enviar o SAF-T validado', feito: temDados, to: '/saft', nota: 'Validamos segundo as regras da AGT.' },
    { label: 'Histórico de 12 meses ou mais', feito: historicoLongo, to: '/saft', nota: 'Recomendado: dá mais base ao score.' },
  ];
  const feitos = prontidao.filter(p => p.feito).length;
  const prontidaoPct = Math.round((feitos / prontidao.length) * 100);
  const proximo = prontidao.find(p => !p.feito);

  return (
    <MainLayout
      title="O teu capital de giro"
      description="O teu histórico de faturação, preparado para apresentares a financiadores autorizados."
      loading={isLoading}
    >
      <div className="space-y-6">
        {/* SEM EMPRESA */}
        {!empresa && (
          <Card className="border-primary/30 bg-primary/5">
            <CardContent className="flex flex-col sm:flex-row sm:items-center gap-4 p-5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                <Building2 className="w-5 h-5 text-primary-ink dark:text-primary-ink" aria-hidden="true" />
              </div>
              <div className="flex-1">
                <p className="font-semibold">Regista a tua empresa</p>
                <p className="text-sm text-muted-foreground">
                  Precisamos do NIF para validar os teus ficheiros SAF-T.
                </p>
              </div>
              <Button asChild><Link to="/empresa">Registar empresa</Link></Button>
            </CardContent>
          </Card>
        )}

        {/* SEM DADOS */}
        {!temDados && (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center text-center gap-4 py-14">
              <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
                <Upload className="w-7 h-7 text-primary-ink dark:text-primary-ink" aria-hidden="true" />
              </div>
              <div>
                <p className="text-lg font-semibold">Envia o teu primeiro SAF-T</p>
                <p className="text-sm text-muted-foreground max-w-md mt-1">
                  Exporta o SAF-T (AO) do software que já usas e envia-o aqui. Validamos o ficheiro
                  segundo as regras da AGT e calculamos o teu score e uma referência de limite.
                </p>
              </div>
              <Button asChild size="lg">
                <Link to="/saft">Enviar SAF-T <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" /></Link>
              </Button>
              {porRever > 0 && (
                <p className="text-xs text-muted-foreground">
                  Tens {porRever} {porRever === 1 ? 'ficheiro' : 'ficheiros'} por rever em Enviar SAF-T.
                </p>
              )}
            </CardContent>
          </Card>
        )}

        <Card className="rounded-2xl">
          <CardContent className="flex flex-col items-center gap-5 p-5 sm:flex-row sm:items-center">
            <Anel ativo={2} compacto />
            <div className="flex-1 text-center sm:text-left">
              <p className="text-xs font-medium text-muted-foreground">Exemplo ilustrativo · fase do pedido</p>
              <h2 className="mt-1 font-display text-xl font-semibold">O teu ciclo</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Venda, dossier, pedido, desembolso, compra e reembolso — cada fase ligada à sua prova.
              </p>
            </div>
            <Button asChild variant="outline">
              <Link to="/dinheiro">Ver fluxo do dinheiro</Link>
            </Button>
          </CardContent>
        </Card>

        {temDados && (
          <>
            {/* RESUMO: SCORE */}
            <Card className="border-primary/20 bg-primary/5">
              <CardContent className="flex flex-col items-center gap-6 p-6 md:flex-row md:p-8">
                <ScoreRing valor={score.score} />
                <div className="flex-1 text-center md:text-left">
                  <p className="text-xs font-semibold text-primary-ink">Estimativa Aptus</p>
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-2 md:justify-start">
                    <Badge className="text-sm">Classe {score.classe}</Badge>
                    <span className="text-sm text-muted-foreground">{classeLabel[score.classe]}</span>
                  </div>
                  <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">
                    Calculado com {score.mesesAnalisados} {score.mesesAnalisados === 1 ? 'mês' : 'meses'} de SAF-T validado.
                    Mostra a consistência e a conformidade da tua faturação ao financiador.
                  </p>
                </div>
                <div className="flex w-full flex-col gap-2 md:w-auto">
                  <Button asChild size="lg">
                    <Link to="/credito">
                      <Send className="mr-2 h-4 w-4" aria-hidden="true" /> Escolher financiadores
                    </Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link to="/saft"><Upload className="mr-2 h-4 w-4" aria-hidden="true" /> Enviar novo SAF-T</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* KPIs */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                    <Banknote className="h-4 w-4" aria-hidden="true" /> Referência de limite
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="font-display text-2xl font-semibold tabular-nums">{kz(score.limiteRecomendado)}</p>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    Estimativa · até {score.prazoMeses} meses · taxa indicativa {score.taxaMensal}%/mês
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                    <TrendingUp className="h-4 w-4" aria-hidden="true" /> Faturação média
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="font-display text-2xl font-semibold tabular-nums">{kz(score.mediaMensal)}</p>
                  <p className="mt-2 text-xs text-muted-foreground">por mês</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                    {score.crescimentoPct >= 0 ? (
                      <TrendingUp className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <TrendingDown className="h-4 w-4" aria-hidden="true" />
                    )}
                    Crescimento
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p
                    className={`font-display text-2xl font-semibold tabular-nums ${
                      score.crescimentoPct >= 0
                        ? 'text-success dark:text-success-foreground'
                        : 'text-destructive dark:text-destructive-foreground'
                    }`}
                  >
                    {score.crescimentoPct > 0 ? '+' : ''}{score.crescimentoPct}%
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">nos meses analisados</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" /> SAF-T validados
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="font-display text-2xl font-semibold tabular-nums">{validados.length}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {porRever > 0
                      ? `${porRever} ${porRever === 1 ? 'ficheiro' : 'ficheiros'} por rever`
                      : `${score.mesesAnalisados} meses analisados`}
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* AVISO */}
            <div
              role="note"
              className="flex items-start gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm leading-relaxed text-muted-foreground"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary-ink dark:text-primary-ink" aria-hidden="true" />
              <p>
                <strong className="text-foreground">Estimativa, não decisão de crédito.</strong> O score e a
                referência de limite vêm dos ficheiros SAF-T que enviaste. Medem consistência e conformidade,
                não preveem incumprimento e não substituem a análise do financiador. As condições, a decisão e o
                desembolso são do financiador, e a Aptus não é uma instituição financeira.
              </p>
            </div>

            {/* SAZONALIDADE + SCORE */}
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <CalendarRange className="h-4 w-4 text-primary-ink dark:text-primary-ink" aria-hidden="true" /> Sazonalidade da faturação
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div
                    role="img"
                    aria-label={
                      picoMes
                        ? `Faturação mensal de ${meses.length} meses. Pico em ${picoMes.mes}, com ${kz(picoMes.total)}.`
                        : 'Faturação mensal'
                    }
                    className="flex h-40 items-end gap-1.5"
                  >
                    {meses.map((m, i) => (
                      <div key={m.mes} className="group flex flex-1 flex-col items-center gap-1" aria-hidden="true">
                        <div
                          className={`w-full rounded-t-md transition-colors ${
                            picoMes && m.mes === picoMes.mes ? 'bg-primary' : 'bg-primary/60 group-hover:bg-primary'
                          }`}
                          style={{ height: `${Math.max(4, (m.total / maxMes) * 100)}%` }}
                          title={`${m.mes}: ${kz(m.total)}`}
                        />
                        <span
                          className={`whitespace-nowrap text-[10px] text-muted-foreground ${
                            meses.length > 8 ? 'origin-left rotate-45' : ''
                          } ${i % passoEtiqueta === 0 ? '' : 'invisible'}`}
                        >
                          {m.mes.slice(2)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-8 grid grid-cols-3 gap-3 text-sm">
                    <div className="rounded-xl bg-muted/50 p-3">
                      <p className="text-xs text-muted-foreground">Mês de pico</p>
                      <p className="mt-1 font-semibold tabular-nums">{picoMes ? picoMes.mes : '—'}</p>
                    </div>
                    <div className="rounded-xl bg-muted/50 p-3">
                      <p className="text-xs text-muted-foreground">Mês mais fraco</p>
                      <p className="mt-1 font-semibold tabular-nums">{valeMes ? valeMes.mes : '—'}</p>
                    </div>
                    <div className="rounded-xl bg-muted/50 p-3">
                      <p className="text-xs text-muted-foreground">Volatilidade</p>
                      <p className="mt-1 font-semibold tabular-nums">{(score.volatilidade * 100).toFixed(0)}%</p>
                    </div>
                  </div>
                  <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                    Quanto mais estável a faturação, maior a referência de limite. Usa o mês de pico e o mês mais
                    fraco para escolher o momento do teu pedido.
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <FileCheck2 className="h-4 w-4 text-primary-ink dark:text-primary-ink" aria-hidden="true" /> Como o score é calculado
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {breakdownItems.map(item => (
                    <div key={item.label}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span>{item.label}</span>
                        <span className="font-semibold tabular-nums">{item.valor} / {item.max}</span>
                      </div>
                      <Progress value={(item.valor / item.max) * 100} className="h-1.5" aria-label={item.label} />
                    </div>
                  ))}

                  {aMelhorar.length > 0 && (
                    <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
                      <p className="flex items-center gap-2 text-sm font-semibold">
                        <Lightbulb className="h-4 w-4 text-primary-ink dark:text-primary-ink" aria-hidden="true" /> Onde podes melhorar
                      </p>
                      <ul className="mt-2 space-y-2 text-xs leading-relaxed text-muted-foreground">
                        {aMelhorar.map(i => (
                          <li key={i.chave}>
                            <span className="font-medium text-foreground">{i.label}:</span> {dicas[i.chave]}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        )}

        {/* PRONTIDÃO + FINANCIADORES */}
        <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-4">
                <CardTitle className="text-base">Prontidão do teu dossier</CardTitle>
                <span className="text-sm font-semibold tabular-nums text-primary-ink dark:text-primary-ink">{prontidaoPct}%</span>
              </div>
              <Progress value={prontidaoPct} className="h-1.5" aria-label="Prontidão do dossier" />
            </CardHeader>
            <CardContent className="space-y-3">
              <ol className="space-y-2">
                {prontidao.map((p, i) => (
                  <li key={p.label}>
                    <Link
                      to={p.to}
                      className="flex items-start gap-3 rounded-xl border border-border p-4 text-sm transition-colors hover:bg-muted/50"
                    >
                      {p.feito ? (
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success dark:text-success-foreground" aria-hidden="true" />
                      ) : (
                        <Circle className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground/50" aria-hidden="true" />
                      )}
                      <span>
                        <span className={p.feito ? 'text-muted-foreground line-through' : 'font-medium'}>{p.label}</span>
                        {p.feito && <span className="sr-only"> (concluído)</span>}
                        <span className="sr-only"> Passo {i + 1}.</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">{p.nota}</span>
                      </span>
                    </Link>
                  </li>
                ))}
                <li>
                  <Link
                    to="/documentos"
                    className="flex items-start gap-3 rounded-xl border border-border p-4 text-sm transition-colors hover:bg-muted/50"
                  >
                    <ClipboardList className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground/70" aria-hidden="true" />
                    <span>
                      <span className="font-medium">Reunir os documentos que o financiador pede</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        Cada financiador define a sua lista. Confirma sempre com ele.
                      </span>
                    </span>
                  </Link>
                </li>
              </ol>
              {proximo && (
                <Button asChild className="w-full sm:w-auto">
                  <Link to={proximo.to}>
                    Próximo passo: {proximo.label} <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              )}
            </CardContent>
          </Card>

          <Card className="border-primary/20">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Landmark className="h-4 w-4 text-primary-ink dark:text-primary-ink" aria-hidden="true" /> Quem recebe o teu dossier
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <p className="leading-relaxed text-muted-foreground">
                Tu escolhes a que financiadores autorizados enviar o dossier, com o teu consentimento.
              </p>
              <ul className="space-y-2">
                <li className="flex items-start gap-2">
                  <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-primary-ink dark:text-primary-ink" aria-hidden="true" />
                  <span>Sociedades de microcrédito autorizadas pelo BNA</span>
                </li>
                <li className="flex items-start gap-2">
                  <Landmark className="mt-0.5 h-4 w-4 shrink-0 text-primary-ink dark:text-primary-ink" aria-hidden="true" />
                  <span>Os bancos com que já trabalhas</span>
                </li>
              </ul>
              <Button asChild className="w-full" disabled={!temDados}>
                <Link to="/credito">Escolher financiadores</Link>
              </Button>
              {!temDados && (
                <p className="text-xs text-muted-foreground">Envia primeiro um SAF-T para gerares o teu dossier.</p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* PEDIDOS */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="font-display text-base">
              {temPedidos ? 'Para onde vai o dinheiro' : 'Os teus pedidos'}
            </CardTitle>
            <Button variant="ghost" size="sm" asChild><Link to="/credito">Ver todos</Link></Button>
          </CardHeader>
          <CardContent>
            {pedidos.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <AlertCircle className="h-4 w-4" aria-hidden="true" /> Ainda não fizeste nenhum pedido.
              </p>
            ) : (
              <div className="divide-y">
                <p className="mb-2 rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground">
                  A decisão e o desembolso são sempre do financiador. A Aptus regista o fluxo e os documentos.
                </p>
                {pedidos.slice(0, 4).map(p => (
                  <div key={p.id} className="flex items-center justify-between py-3">
                    <div>
                      <p className="font-semibold tabular-nums">{kz(p.valor_solicitado)}</p>
                      <p className="text-xs text-muted-foreground">{p.finalidade || 'Capital de giro'}</p>
                    </div>
                    <Badge variant="secondary" className="capitalize">{String(p.estado).replace(/_/g, ' ')}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}