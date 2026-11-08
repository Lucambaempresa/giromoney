import logoGiroSymbol from '@/assets/giro-symbol.svg';
import { cn } from '@/lib/utils';

type LoadingGiroProps = {
  label?: string;
  compact?: boolean;
};

export function LoadingGiro({ label = 'A preparar o Giro', compact = false }: LoadingGiroProps) {
  return (
    <div className={cn(
      'flex flex-col items-center justify-center gap-5 bg-background',
      compact ? 'min-h-[52vh] py-10' : 'min-h-screen px-6',
    )}>
      <div className="relative grid aspect-square w-28 place-items-center" role="status" aria-label={label}>
        <span
          className="absolute inset-0 rounded-full border-[3px] border-primary/15 border-t-primary motion-safe:animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />
        <img src={logoGiroSymbol} alt="Giro" className="h-12 w-12 object-contain" />
      </div>
      <p className="text-sm font-medium text-muted-foreground" aria-live="polite">{label}</p>
    </div>
  );
}
