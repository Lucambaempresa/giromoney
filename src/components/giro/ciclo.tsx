import { Banknote, Check, Circle, FileText, HandCoins, Store, Truck } from 'lucide-react';

type EstadoEtapa = 'concluida' | 'atual' | 'pendente';

export function EtapaCiclo({
  titulo,
  estado,
  detalhe,
}: {
  titulo: string;
  estado: EstadoEtapa;
  detalhe?: string;
}) {
  const Icon = estado === 'concluida' ? Check : estado === 'atual' ? Circle : Circle;
  const tone = estado === 'atual' ? 'border-primary bg-primary/10 text-primary-ink' : 'border-border bg-background text-muted-foreground';

  return (
    <div className={`flex items-start gap-3 rounded-xl border p-3 ${tone}`} aria-current={estado === 'atual' ? 'step' : undefined}>
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${estado === 'atual' ? 'fill-primary/15' : ''}`} aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">{titulo}</p>
        {detalhe && <p className="mt-1 text-xs text-muted-foreground">{detalhe}</p>}
      </div>
    </div>
  );
}

export function FluxoDoDinheiro({
  aprovado,
  pago,
  comprovado,
  documentosEmFalta,
}: {
  aprovado: number;
  pago: number;
  comprovado: number;
  documentosEmFalta: number;
}) {
  const moeda = (valor: number) => new Intl.NumberFormat('pt-AO', {
    style: 'currency',
    currency: 'AOA',
    maximumFractionDigits: 0,
  }).format(valor);

  const montantes = [
    { label: 'Aprovado pelo financiador', value: aprovado, Icon: Banknote },
    { label: 'Pago pelo financiador', value: pago, Icon: HandCoins },
    { label: 'Comprovado com documentos', value: comprovado, Icon: FileText },
  ];

  return (
    <section className="rounded-2xl border bg-card p-5" aria-labelledby="fluxo-dinheiro-titulo">
      <h2 id="fluxo-dinheiro-titulo" className="font-display text-lg font-semibold">O teu dinheiro a dar a volta</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {montantes.map(({ label, value, Icon }) => (
          <div key={label} className="rounded-2xl bg-muted/40 p-4">
            <Icon className="h-4 w-4 text-primary-ink" aria-hidden="true" />
            <p className="mt-3 text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 font-display text-base font-semibold tabular-nums">{moeda(value)}</p>
          </div>
        ))}
      </div>
      <p className={`mt-4 rounded-xl px-3 py-2 text-sm ${documentosEmFalta > 0 ? 'bg-warning/15 text-warning-foreground' : 'bg-primary/10 text-foreground'}`}>
        {documentosEmFalta === 0
          ? 'Não há documentos em falta.'
          : `${documentosEmFalta} ${documentosEmFalta === 1 ? 'documento em falta' : 'documentos em falta'}.`}
      </p>
    </section>
  );
}

export type CaminhoCompraValor = 'rede_giro' | 'outro_fornecedor' | 'tomador';

const caminhos: {
  value: CaminhoCompraValor;
  title: string;
  description: string;
  Icon: typeof Store;
}[] = [
  {
    value: 'rede_giro',
    title: 'Comprar na Rede Aptus',
    description: 'Fornecedores verificados. É opcional.',
    Icon: Store,
  },
  {
    value: 'outro_fornecedor',
    title: 'Comprar a outro fornecedor',
    description: 'Escolhes o fornecedor e anexas a proforma.',
    Icon: Truck,
  },
  {
    value: 'tomador',
    title: 'Receber e comprar tu',
    description: 'Só se o financiador autorizar; exige mais comprovativos.',
    Icon: Banknote,
  },
];

export function CaminhoCompra({
  value,
  defaultValue,
  onChange,
  disabled = false,
}: {
  value?: CaminhoCompraValor | null;
  defaultValue?: CaminhoCompraValor;
  onChange?: (value: CaminhoCompraValor) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="space-y-3">
      <legend className="mb-3 font-display text-lg font-semibold">Como queres fazer a compra?</legend>
      <div className="grid gap-3">
        {caminhos.map(({ value: option, title, description, Icon }) => (
          <label
            key={option}
            className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors focus-within:ring-2 focus-within:ring-ring ${
              value === option ? 'border-primary bg-primary/10' : 'border-border bg-background'
            } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
          >
            <input
              type="radio"
              name="caminho-compra"
              value={option}
              checked={value === undefined ? undefined : value === option}
              defaultChecked={value === undefined && defaultValue === option}
              onChange={onChange ? () => onChange(option) : undefined}
              className="mt-1 h-4 w-4 accent-primary"
            />
            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary-ink" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{title}</span>
              <span className="mt-1 block text-xs text-muted-foreground">{description}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Nivel({
  rapidez,
  controlo,
}: {
  rapidez: 1 | 2 | 3;
  controlo: 1 | 2 | 3;
}) {
  const items = [
    { label: 'Rapidez', value: rapidez },
    { label: 'Controlo', value: controlo },
  ];

  return (
    <div className="space-y-3">
      {items.map(({ label, value }) => (
        <div key={label} className="flex items-center justify-between gap-4">
          <span className="text-sm">{label}</span>
          <span className="flex gap-1" role="img" aria-label={`${label}: nível ${value} de 3`}>
            {[1, 2, 3].map(segment => (
              <span
                key={segment}
                aria-hidden="true"
                className={`h-2.5 w-7 rounded-full ${segment <= value ? 'bg-primary' : 'bg-muted'}`}
              />
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}

export type FasePedido = {
  id: string;
  titulo: string;
  detalhe?: string;
  estado: EstadoEtapa;
};

export function LinhaDoTempo({ fases }: { fases: FasePedido[] }) {
  return (
    <ol className="space-y-2" aria-label="Fases do pedido">
      {fases.map((fase, index) => (
        <li key={fase.id} className="relative">
          {index < fases.length - 1 && <span className="absolute bottom-[-0.5rem] left-[1.375rem] top-10 w-px bg-border" aria-hidden="true" />}
          <EtapaCiclo titulo={fase.titulo} estado={fase.estado} detalhe={fase.detalhe} />
        </li>
      ))}
    </ol>
  );
}
