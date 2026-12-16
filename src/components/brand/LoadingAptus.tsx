import { cn } from '@/lib/utils';
import { Elos } from './Elos';

export type LoadingAptusProps = {
  label?: string;
  compact?: boolean;
};

export function LoadingAptus({ label = 'A carregar a Aptus', compact = false }: LoadingAptusProps) {
  return (
    <div className={cn(
      'flex flex-col items-center justify-center gap-5 bg-background',
      compact ? 'min-h-[52vh] py-10' : 'min-h-screen px-6',
    )}>
      <div className="aptus-loader-mark grid aspect-square w-24 place-items-center rounded-2xl bg-icon-tile shadow-sm" role="status" aria-label={label}>
        <Elos size={64} animated />
      </div>
      <p className="text-sm font-medium text-muted-foreground" aria-live="polite">{label}</p>
    </div>
  );
}
