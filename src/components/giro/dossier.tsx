import type { ReactNode } from 'react';
import { BadgeCheck, FileCheck2, FileText, Fingerprint, LockKeyhole, Receipt, ShieldCheck, Upload, Wallet } from 'lucide-react';

export type EstadoDocumento = 'em_falta' | 'em_validacao' | 'validado' | 'rejeitado';

const estadosDocumento: Record<EstadoDocumento, { label: string; className: string }> = {
  em_falta: { label: 'Em falta', className: 'bg-warning/15 text-warning-foreground' },
  em_validacao: { label: 'Em validação', className: 'bg-muted text-muted-foreground' },
  validado: { label: 'Validado', className: 'bg-primary/15 text-foreground' },
  rejeitado: { label: 'Rejeitado', className: 'bg-destructive/15 text-destructive' },
};

export function EstadoBadge({ estado }: { estado: EstadoDocumento }) {
  const current = estadosDocumento[estado];
  return <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${current.className}`}>{current.label}</span>;
}

type TipoDocumento = 'saft' | 'proforma' | 'fatura' | 'comprovativo' | 'certidao' | 'outro';

const iconesDocumento: Record<TipoDocumento, typeof FileText> = {
  saft: FileCheck2,
  proforma: Receipt,
  fatura: Receipt,
  comprovativo: Wallet,
  certidao: BadgeCheck,
  outro: FileText,
};

export function DocumentoCard({
  tipo,
  nome,
  data,
  autor,
  hash,
  estado,
  acao,
}: {
  tipo: TipoDocumento;
  nome: string;
  data?: string;
  autor?: string;
  hash?: string;
  estado: EstadoDocumento;
  acao?: ReactNode;
}) {
  const Icon = iconesDocumento[tipo];
  const hashCurto = hash?.slice(0, 8);

  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{nome}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {data && <span>{data}</span>}
            {autor && <span>Por {autor}</span>}
            <span className="inline-flex items-center gap-1" title={hashCurto ? `Impressão digital ${hashCurto}` : 'Impressão digital não registada'}>
              <LockKeyhole className="h-3 w-3" aria-hidden="true" />
              <Fingerprint className="h-3 w-3" aria-hidden="true" />
              {hashCurto ?? 'Impressão digital não registada'}
            </span>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 sm:justify-end">
        <EstadoBadge estado={estado} />
        {acao}
      </div>
    </article>
  );
}

export function DossierView({
  empresa,
  score,
  children,
}: {
  empresa: string;
  score?: number | null;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 print:max-w-none print:space-y-4">
      <header className="rounded-3xl border bg-background p-6 print:rounded-none print:border-0 print:p-0">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-8 w-8 text-primary" aria-hidden="true" />
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Dossier Giro</p>
            <h1 className="font-display text-2xl font-bold">{empresa}</h1>
          </div>
        </div>
        <p className="mt-5 text-sm text-muted-foreground">
          Estimativa, não decisão de crédito.
          {score !== undefined && score !== null && <span className="ml-2 font-semibold text-foreground">{score} pontos</span>}
        </p>
      </header>
      <div className="space-y-5">{children}</div>
      <footer className="border-t py-4 text-xs leading-relaxed text-muted-foreground">
        O Giro organiza e apresenta informação. Não é uma instituição financeira, não concede crédito nem move dinheiro.
        A decisão e o desembolso são do financiador. Uma proforma não é documento fiscal.
      </footer>
    </main>
  );
}

export type PoliticaCaminho = {
  nome: string;
  aceite: string;
  limite?: string;
};

export function PoliticaFinanciador({ caminhos }: { caminhos: PoliticaCaminho[] }) {
  return (
    <section className="rounded-3xl border bg-card p-5" aria-labelledby="politica-financiador-titulo">
      <h2 id="politica-financiador-titulo" className="font-display text-lg font-semibold">Política de compra</h2>
      <p className="mt-1 text-sm text-muted-foreground">O financiador define os caminhos aceites e os respetivos limites.</p>
      <ul className="mt-4 space-y-3">
        {caminhos.map(caminho => (
          <li key={caminho.nome} className="rounded-2xl bg-muted/40 p-4">
            <div className="flex items-start gap-3">
              <Upload className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold">{caminho.nome}</p>
                <p className="mt-1 text-sm text-muted-foreground">{caminho.aceite}</p>
                {caminho.limite && <p className="mt-2 text-xs text-muted-foreground">{caminho.limite}</p>}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export type AcessoRegistado = {
  id: string;
  evento: string;
  autor?: string;
  data: string;
  detalhe?: string;
};

export function RegistoAcessos({ acessos }: { acessos: AcessoRegistado[] }) {
  return (
    <section className="rounded-3xl border bg-card p-5" aria-labelledby="registo-acessos-titulo">
      <h2 id="registo-acessos-titulo" className="font-display text-lg font-semibold">Registo de acessos</h2>
      {acessos.length === 0 ? (
        <p className="mt-3 rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground">Ainda não há acessos registados.</p>
      ) : (
        <ol className="mt-4 divide-y divide-border">
          {acessos.map(acesso => (
            <li key={acesso.id} className="flex flex-col gap-1 py-3 first:pt-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
              <div>
                <p className="text-sm font-medium">{acesso.evento}</p>
                <p className="text-xs text-muted-foreground">
                  {acesso.autor ?? 'Autor não registado'}{acesso.detalhe ? ` · ${acesso.detalhe}` : ''}
                </p>
              </div>
              <time dateTime={acesso.data} className="shrink-0 text-xs text-muted-foreground">
                {new Date(acesso.data).toLocaleString('pt-AO')}
              </time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
