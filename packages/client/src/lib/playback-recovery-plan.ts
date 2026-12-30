import type { RecoveryPlan } from './music-playback-engine';

/** Bounded stream recovery: 3 retries with backoff, then skip. */
export function playbackRecoveryPlan(input: {
  attempt: number;
  errorKind: 'network' | 'decode' | 'src-not-supported' | 'aborted' | 'unknown';
}): RecoveryPlan {
  if (input.errorKind === 'decode' || input.errorKind === 'src-not-supported') {
    return { action: 'skip', delayMs: 0, reason: `unplayable source (${input.errorKind})` };
  }
  if (input.attempt >= 3) {
    return { action: 'skip', delayMs: 0, reason: 'stream failed after 3 retries' };
  }
  return {
    action: 'retry',
    delayMs: [500, 1500, 4000][input.attempt] ?? 4000,
    reason: `retrying stream (${input.errorKind})`,
  };
}
