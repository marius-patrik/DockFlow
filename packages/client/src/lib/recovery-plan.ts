import type { RecoveryPlan } from './video-performance';

/** Pipeline crash recovery: restart two seconds before the crash
 * point (decoder warm-up), keep the queue, tell the user plainly. */
export function recoveryPlan(input: {
  positionSec: number;
  queueLength: number;
  crashKind: string;
}): RecoveryPlan {
  const restartAtSec = Math.max(
    0,
    (Number.isFinite(input.positionSec) ? input.positionSec : 0) - 2,
  );
  return {
    restartAtSec,
    preserveQueue: true,
    notice: `Playback pipeline restarted after ${input.crashKind}; resuming at ${restartAtSec.toFixed(0)}s${input.queueLength > 0 ? `, queue of ${input.queueLength} kept` : ''}.`,
  };
}
