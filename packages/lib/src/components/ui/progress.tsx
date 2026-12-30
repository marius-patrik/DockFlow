'use client';

import { Progress as ProgressPrimitive } from '@base-ui/react/progress';
import { cn } from 'cn';
import { resolveJobProgress } from '../../progress/resolve-job-progress';
import { resolveProgressDisplay } from '../../progress/resolve-progress-display';

function Progress({ className, children, value, ...props }: ProgressPrimitive.Root.Props) {
  return (
    <ProgressPrimitive.Root
      value={value}
      data-slot="progress"
      className={cn('flex flex-wrap gap-3', className)}
      {...props}
    >
      {children}
      <ProgressTrack>
        <ProgressIndicator />
      </ProgressTrack>
    </ProgressPrimitive.Root>
  );
}

function ProgressTrack({ className, ...props }: ProgressPrimitive.Track.Props) {
  return (
    <ProgressPrimitive.Track
      className={cn(
        'relative flex h-1 w-full items-center overflow-x-hidden rounded-full bg-muted',
        className,
      )}
      data-slot="progress-track"
      {...props}
    />
  );
}

function ProgressIndicator({ className, ...props }: ProgressPrimitive.Indicator.Props) {
  return (
    <ProgressPrimitive.Indicator
      data-slot="progress-indicator"
      className={cn(
        'h-full bg-primary transition-[width] duration-(--motion-duration-base) ease-(--motion-ease-standard)',
        className,
      )}
      {...props}
    />
  );
}

function ProgressLabel({ className, ...props }: ProgressPrimitive.Label.Props) {
  return (
    <ProgressPrimitive.Label
      className={cn('text-sm font-medium', className)}
      data-slot="progress-label"
      {...props}
    />
  );
}

function ProgressValue({ className, ...props }: ProgressPrimitive.Value.Props) {
  return (
    <ProgressPrimitive.Value
      className={cn('ms-auto text-sm text-muted-foreground tabular-nums', className)}
      data-slot="progress-value"
      {...props}
    />
  );
}

/**
 * Honest progress (UX §10): determinate bar + percent only when the
 * total is measurable, stage label otherwise, ETA only when reliable.
 */
function HonestProgress({
  done,
  total,
  stage,
  elapsedMs,
  fraction,
  status,
  className,
}: {
  done?: number | undefined;
  total?: number | undefined;
  stage?: string | undefined;
  elapsedMs?: number | undefined;
  /** Fraction-reporting job: measured 0–1 plus its status. */
  fraction?: number | null | undefined;
  status?: string | undefined;
  className?: string | undefined;
}) {
  const display =
    status !== undefined
      ? resolveJobProgress({ status, progress: fraction, stage })
      : resolveProgressDisplay({ done, total, stage, elapsedMs });
  if (display.kind === 'indeterminate') {
    return (
      <div className={cn('flex flex-col gap-2', className)} role="status">
        <Progress value={null} aria-label={display.stage ?? 'Working'} />
        {display.stage ? (
          <span className="text-sm text-muted-foreground">{display.stage}</span>
        ) : null}
      </div>
    );
  }
  const eta =
    display.etaMs !== null ? ` · about ${Math.max(1, Math.round(display.etaMs / 1000))}s left` : '';
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <Progress value={display.percent} aria-label={stage ?? 'Progress'}>
        <ProgressLabel>{stage ?? 'Progress'}</ProgressLabel>
        <ProgressValue>{() => `${display.percent}%${eta}`}</ProgressValue>
      </Progress>
    </div>
  );
}

export { HonestProgress, Progress, ProgressIndicator, ProgressTrack };
