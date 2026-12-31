import { normalizeReconnectPolicy } from './normalize-reconnect-policy';
import type { ReconnectPlan, ReconnectPolicy } from './video-streaming';

export function reconnectPlan(
  attempt: number,
  policy: ReconnectPolicy,
  positionSec: number,
  live: boolean,
): ReconnectPlan {
  const p = normalizeReconnectPolicy(policy);
  if (attempt >= p.maxRetries) {
    return {
      shouldRetry: false,
      delayMs: 0,
      resumeAtSec: null,
      seekToLiveEdge: false,
      giveUpReason: `Gave up after ${p.maxRetries} reconnect attempts`,
    };
  }
  return {
    shouldRetry: true,
    delayMs: Math.min(p.capMs, p.baseDelayMs * 2 ** Math.max(0, attempt)),
    resumeAtSec: live ? null : Math.max(0, positionSec),
    seekToLiveEdge: live,
    giveUpReason: null,
  };
}
