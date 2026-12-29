/**
 * Current landing is integrator batch-merge + direct-push dev
 * (see .agents/AGENTS.md § Landing); this module's PR-pile table
 * governs only when PRs exist (promotion/external/risky).
 *
 * Landing/admission policy: the merge-queue decision, encoded so no
 * coordinator judgement call is needed per pile (Patrik 2026-12-28,
 * lever C; ADR-0037). Research conclusion: GitHub native merge queue
 * is unavailable on a personal-account repo; self-hosted batching
 * queues (MergeLoop, merge-steward) are young and speculative
 * merging re-runs CI per speculation — the exact cost strict dev
 * already imposes; Kodiak is serial-only. The DIY batch train
 * (.dev/scripts/land-all.ts: size-balanced batches, split-on-fail bisect,
 * auto-merge armed, hygiene caps armed PRs to batches + oldest) is
 * the queue. This module is its trigger table, consumed by
 * dispatch.ts (admission), merge-queue.ts (serial refusal) and
 * land-all.ts defaults; thresholds are the policy, change them here.
 */

/** Ready PRs into dev at/below this: serial oldest-first is fine. */
export const SERIAL_MAX_READY = 4;
/** Above SERIAL_MAX_READY: batch train. Above this: mega batch +
 * production admission freeze (landing is the bottleneck; new
 * slices only grow the pile and every merge invalidates the rest). */
export const MEGA_MIN_READY = 13;
/** Unlanded tips + dirty worktrees cap (dispatch.ts, existing). */
export const WIP_LIMIT = 24;

export type LandingMode = 'serial' | 'batch' | 'mega';

export interface LandingDecision {
  mode: LandingMode;
  /** land-all --batches value for this mode (0 = serial). */
  batches: number;
  /** New non-integration slices may dispatch. */
  admissionOpen: boolean;
  reason: string;
  /** The exact command that executes this mode. */
  command: string;
}

/** Pure trigger table (unit-tested). */
export function landingDecision(readyPrs: number): LandingDecision {
  if (readyPrs >= MEGA_MIN_READY) {
    return {
      mode: 'mega',
      batches: 8,
      admissionOpen: false,
      reason: `${readyPrs} ready PRs >= ${MEGA_MIN_READY}: mega batch, production admission frozen until the pile drops below ${MEGA_MIN_READY}`,
      command: 'bun run land --batches 8',
    };
  }
  if (readyPrs > SERIAL_MAX_READY) {
    return {
      mode: 'batch',
      batches: Math.min(4, Math.ceil(readyPrs / 10)),
      admissionOpen: true,
      reason: `${readyPrs} ready PRs > ${SERIAL_MAX_READY}: batch train (serial merges invalidate every other PR under strict dev)`,
      command: 'bun run land',
    };
  }
  return {
    mode: 'serial',
    batches: 0,
    admissionOpen: true,
    reason: `${readyPrs} ready PRs <= ${SERIAL_MAX_READY}: serial oldest-first, auto-merge cap applies`,
    command: 'bun .dev/scripts/merge-queue.ts <branch>',
  };
}

const INTEGRATION_SLUG = /land|cleanup|hygiene|merge|sync|integrat/;

/** Admission gate for dispatch.ts (pure, unit-tested): integration
 * work always dispatches; production freezes in mega mode. */
export function admissionDecision(input: { readyPrs: number; slug: string }): {
  allowed: boolean;
  reason: string;
} {
  if (INTEGRATION_SLUG.test(input.slug)) return { allowed: true, reason: 'integration task' };
  const d = landingDecision(input.readyPrs);
  return d.admissionOpen
    ? { allowed: true, reason: d.reason }
    : {
        allowed: false,
        reason: `admission frozen: ${d.reason}. Land first (${d.command}), then dispatch. Escape: DOCKFLOW_ALLOW_OVER_WIP=1 (record why in TODO)`,
      };
}
