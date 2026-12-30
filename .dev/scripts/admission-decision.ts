/**
 * Admission (2026-12-28 16:57: waiting for the pile to drain
 * does not get it done faster): production starts while batches
 * land. The pile (unlanded tips + dirty) is informational, never a
 * blocker; admission is capped only by machine load headroom and
 * CI queue depth. Integration tasks always dispatch. Every pushed
 * slice branch is enqueued for the land-queue daemon, so production
 * never waits for a drain.
 */
export function admissionDecision(input: {
  slug: string;
  loadOk: boolean;
  loadReasons?: string[];
  /** Queued CI runs; null = unknown (API unavailable, fail open). */
  ciQueued: number | null;
  ciQueueLimit: number;
  tips: number;
  dirty: number;
}): { allowed: boolean; wip: number; batch: string; reason: string } {
  const wip = input.tips + input.dirty;
  const batch = 'land-queue';
  if (/land|cleanup|hygiene|merge|sync/.test(input.slug)) {
    return { allowed: true, wip, batch, reason: 'integration task' };
  }
  if (!input.loadOk) {
    return {
      allowed: false,
      wip,
      batch,
      reason: `load headroom: ${(input.loadReasons ?? []).join('; ') || 'overloaded'}`,
    };
  }
  if (input.ciQueued !== null && input.ciQueued >= input.ciQueueLimit) {
    return {
      allowed: false,
      wip,
      batch,
      reason: `CI queue ${input.ciQueued} >= limit ${input.ciQueueLimit}`,
    };
  }
  return {
    allowed: true,
    wip,
    batch,
    reason: `admitted parallel to landing (pile ${wip} informational, batch ${batch})`,
  };
}
