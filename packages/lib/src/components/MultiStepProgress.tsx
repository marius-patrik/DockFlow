import { flowProgress } from '@dockflow/lib/multi-step-flow/flow-progress';
import type { MultiStepFlowStep } from '@dockflow/lib/multi-step-flow/multi-step-flow-types';

/**
 * Shared multi-step progress (UX §18): "Step n of m", a progress
 * bar, and the named steps with done/current/upcoming state, so
 * every flow shows where the person is the same way.
 */
export function MultiStepProgress({
  steps,
  currentId,
  stepOfLabel,
}: {
  steps: MultiStepFlowStep[];
  currentId: string;
  stepOfLabel: string;
}) {
  const progress = flowProgress(steps, currentId);
  if (progress.total < 2) return null;
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{stepOfLabel}</span>
        <span aria-hidden="true">{progress.percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={progress.total}
        aria-valuenow={progress.current}
        aria-label={stepOfLabel}
        className="h-1.5 overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width]"
          style={{ width: `${progress.percent}%` }}
        />
      </div>
      <ol className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {progress.states.map((step) => (
          <li
            key={step.id}
            aria-current={step.state === 'current' ? 'step' : undefined}
            className={
              step.state === 'current'
                ? 'font-medium text-foreground'
                : step.state === 'done'
                  ? 'text-muted-foreground'
                  : 'text-muted-foreground/70'
            }
          >
            {step.state === 'done' ? '✓ ' : ''}
            {step.label}
          </li>
        ))}
      </ol>
    </div>
  );
}
