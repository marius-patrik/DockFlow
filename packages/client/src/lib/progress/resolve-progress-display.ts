/**
 * Progress honesty (UX §10): determinate only when the total is
 * measurable, a stage label otherwise, and time-remaining only when a
 * stable rate over enough elapsed time makes it reliable.
 */
export interface ProgressInput {
  done?: number | undefined;
  total?: number | undefined;
  stage?: string | undefined;
  elapsedMs?: number | undefined;
}

export type ProgressDisplay =
  | { kind: 'determinate'; fraction: number; percent: number; etaMs: number | null }
  | { kind: 'indeterminate'; stage: string | null };

const MIN_ETA_ELAPSED_MS = 2000;
const MIN_ETA_FRACTION = 0.05;

export function resolveProgressDisplay(input: ProgressInput): ProgressDisplay {
  const { done, total, stage, elapsedMs } = input;
  if (
    done === undefined ||
    total === undefined ||
    !Number.isFinite(done) ||
    !Number.isFinite(total) ||
    total <= 0
  ) {
    return { kind: 'indeterminate', stage: stage?.trim() ? stage.trim() : null };
  }
  const fraction = Math.min(1, Math.max(0, done / total));
  const etaMs =
    elapsedMs !== undefined &&
    elapsedMs >= MIN_ETA_ELAPSED_MS &&
    fraction >= MIN_ETA_FRACTION &&
    fraction < 1
      ? Math.round((elapsedMs / fraction) * (1 - fraction))
      : null;
  return { kind: 'determinate', fraction, percent: Math.round(fraction * 100), etaMs };
}
