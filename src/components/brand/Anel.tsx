import type { LucideIcon } from 'lucide-react';
import { Boxes, FileCheck2, Receipt, Repeat, Send, Wallet } from 'lucide-react';

export type EtapaAnel = {
  k: string;
  curto: string;
  icon: LucideIcon;
};

export const ETAPAS_CICLO_GIRO: EtapaAnel[] = [
  { k: 'venda', curto: 'Venda', icon: Receipt },
  { k: 'dossier', curto: 'Dossier', icon: FileCheck2 },
  { k: 'pedido', curto: 'Pedido', icon: Send },
  { k: 'desembolso', curto: 'Desembolso', icon: Wallet },
  { k: 'compra', curto: 'Compra', icon: Boxes },
  { k: 'retorno', curto: 'Reembolso', icon: Repeat },
];

type AnelProps = {
  ativo?: number;
  onSelect?: (index: number) => void;
  foto?: { src: string; alt: string; pos: string };
  compacto?: boolean;
};

export function Anel({ ativo, onSelect, foto, compacto = false }: AnelProps) {
  const circumference = 2 * Math.PI * 40;
  const stagesCount = ETAPAS_CICLO_GIRO.length;

  return (
    <div
      className={`relative mx-auto aspect-square w-full ${compacto ? 'max-w-[108px]' : 'max-w-[520px]'}`}
      role="group"
      aria-label="Etapas do ciclo do dinheiro"
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full text-primary-ink" aria-hidden="true">
        <circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" strokeOpacity="0.3" strokeWidth="0.4" strokeDasharray="1.2 1.8" />
        {ativo !== undefined && (
          <circle
            cx="50"
            cy="50"
            r="40"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - (ativo + 1) / stagesCount)}
            transform="rotate(-90 50 50)"
            className="transition-all duration-700 ease-out"
          />
        )}
      </svg>

      <div className="absolute inset-0 animate-[spin_26s_linear_infinite] motion-reduce:animate-none" aria-hidden="true">
        <span className="absolute left-1/2 top-[10%] h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary shadow-[0_0_0_7px_hsl(var(--primary)/0.18)]" />
      </div>

      <div className="absolute left-1/2 top-1/2 flex h-[52%] w-[52%] -translate-x-1/2 -translate-y-1/2 items-center justify-center overflow-hidden rounded-full border-[6px] border-background bg-muted">
        {foto ? (
          <img src={foto.src} alt={foto.alt} className={`h-full w-full object-cover ${foto.pos}`} />
        ) : (
          <span className="font-display text-2xl font-semibold text-foreground" aria-hidden="true">Aptus</span>
        )}
      </div>

      {ETAPAS_CICLO_GIRO.map((etapa, index) => {
        const angle = ((-90 + (360 / stagesCount) * index) * Math.PI) / 180;
        const x = 50 + 40 * Math.cos(angle);
        const y = 50 + 40 * Math.sin(angle);
        const Icon = etapa.icon;
        const isActive = ativo === index;
        const className = compacto
          ? `absolute flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border ${
          isActive ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-primary-ink dark:text-primary-ink'
            }`
          : `absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:px-3 sm:text-xs ${
              isActive ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground'
            }`;
        const content = (
          <>
            <Icon className={`${compacto ? 'h-3 w-3' : 'h-3.5 w-3.5'} ${isActive ? '' : 'text-primary-ink dark:text-primary-ink'}`} aria-hidden="true" />
            {!compacto && etapa.curto}
          </>
        );

        return onSelect ? (
          <button
            key={etapa.k}
            type="button"
            style={{ left: `${x}%`, top: `${y}%` }}
            className={className}
            onClick={() => onSelect(index)}
            aria-label={`Ver etapa ${etapa.curto}`}
            aria-pressed={isActive}
          >
            {content}
          </button>
        ) : (
          <span
            key={etapa.k}
            style={{ left: `${x}%`, top: `${y}%` }}
            className={className}
            role={compacto ? 'img' : undefined}
            aria-label={compacto ? etapa.curto : undefined}
          >
            {content}
          </span>
        );
      })}
    </div>
  );
}
