import { cn } from '@/lib/utils';

type ElosProps = {
  size?: number;
  animated?: boolean;
  className?: string;
};

export function Elos({ size = 72, animated = false, className }: ElosProps) {
  const dashOffset = animated ? 1 : 0;
  const strokeDasharray = animated ? 1 : undefined;
  const animatedClass = animated ? 'elos-draw' : undefined;

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={cn('shrink-0', className)}
      role="img"
      aria-label="Aptus"
      focusable="false"
    >
      <rect
        x="24"
        y="18"
        width="26"
        height="72"
        rx="13"
        fill="none"
        stroke="hsl(var(--background))"
        strokeWidth="6"
        pathLength="1"
        strokeDasharray={strokeDasharray}
        strokeDashoffset={dashOffset}
        className={animatedClass}
        transform="rotate(-25 37 54)"
      />
      <rect
        x="50"
        y="18"
        width="26"
        height="72"
        rx="13"
        fill="none"
        stroke="hsl(var(--primary))"
        strokeWidth="6"
        pathLength="1"
        strokeDasharray={strokeDasharray}
        strokeDashoffset={dashOffset}
        className={animatedClass}
        transform="rotate(25 63 54)"
      />
    </svg>
  );
}
