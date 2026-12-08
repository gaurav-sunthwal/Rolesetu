import { bandOf } from '@/features/matches/score';
import { cn } from '@/lib/utils';

// One arch from pier to pier; pathLength lets the dash maths stay in score units.
const ARCH = 'M 14 86 A 66 66 0 0 1 146 86';

/** Rolesetu's signature: the score as a setu (bridge) from the resume to the job. */
export function ScoreArch({
  score,
  className,
  draw = false,
}: {
  score: number;
  className?: string;
  /** Draws the arch from empty when it first appears. */
  draw?: boolean;
}) {
  const band = bandOf(score);
  return (
    <div
      className={cn('relative w-44 shrink-0', className)}
      role="img"
      aria-label={`Match score ${score} out of 100: ${band.label}`}
    >
      <svg viewBox="0 0 160 100" className="w-full overflow-visible">
        <path d={ARCH} fill="none" strokeWidth="12" className="stroke-secondary" />
        <path
          d={ARCH}
          fill="none"
          strokeWidth="12"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={100}
          strokeDashoffset={100 - score}
          style={{ '--ring-length': 100 } as React.CSSProperties}
          className={cn(
            draw && 'ring-draw',
            'transition-[stroke-dashoffset] duration-700 motion-reduce:transition-none',
            band.stroke,
          )}
        />
        {/* The two piers the bridge stands on. */}
        <path d="M 14 92 V 100 M 146 92 V 100" strokeWidth="2" className="stroke-foreground/25" />
      </svg>
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center leading-none">
        <span className="font-mono text-5xl font-semibold [font-stretch:78%] tabular-nums">
          {score}
        </span>
        <span className="text-muted-foreground mt-1 text-xs">out of 100</span>
      </div>
    </div>
  );
}
