import type { ProgressDisplay } from './resolve-progress-display';

/**
 * Progress honesty for fraction-reporting jobs (UX checklist §10):
 * a percentage is shown only while the job is actually running (or
 * paused mid-run) with a measured fraction between 0 and 1, or once
 * it is done. A queued job, a running job that has not reported
 * progress yet, and a failed/cancelled job show their stage label
 * with an indeterminate bar — never a fabricated 0%.
 */
export function resolveJobProgress(input: {
  status: string;
  /** Measured completion fraction 0–1, when the job reports one. */
  progress?: number | null | undefined;
  stage?: string | undefined;
}): ProgressDisplay {
  const status = input.status.trim().toLowerCase();
  const stage = input.stage?.trim() ? input.stage.trim() : input.status;
  if (
    status === 'done' ||
    status === 'complete' ||
    status === 'completed' ||
    status === 'finished'
  ) {
    return { kind: 'determinate', fraction: 1, percent: 100, etaMs: null };
  }
  const progress = input.progress;
  if (
    (status === 'running' || status === 'paused' || status === 'working') &&
    progress !== null &&
    progress !== undefined &&
    Number.isFinite(progress) &&
    progress > 0 &&
    progress < 1
  ) {
    return {
      kind: 'determinate',
      fraction: progress,
      percent: Math.round(progress * 100),
      etaMs: null,
    };
  }
  return { kind: 'indeterminate', stage };
}
