import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';

export type LoadingAptusProps = {
  label?: string;
  compact?: boolean;
};

export function LoadingAptus({ label = 'A carregar a Aptus', compact = false }: LoadingAptusProps) {
  return (
    <div
      className={cn(
        'mx-auto w-full max-w-6xl space-y-6 bg-background px-6',
        compact ? 'min-h-[52vh] py-10' : 'min-h-screen py-16',
      )}
      role="status"
      aria-label={label}
      aria-busy="true"
    >
      <span className="sr-only">{label}</span>
      <Skeleton className="h-8 w-56" />
      <div className="grid gap-6 md:grid-cols-2">
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}
