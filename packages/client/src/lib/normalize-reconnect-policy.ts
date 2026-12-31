import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import { DEFAULT_RECONNECT, type ReconnectPolicy } from './video-streaming';
import { clamp } from './video-streaming-clamp';

export function normalizeReconnectPolicy(
  input: PartialUndefined<ReconnectPolicy> | null | undefined,
): ReconnectPolicy {
  const baseDelayMs = clamp(input?.baseDelayMs, 100, 30_000, DEFAULT_RECONNECT.baseDelayMs);
  return {
    maxRetries: clamp(input?.maxRetries, 0, 20, DEFAULT_RECONNECT.maxRetries),
    baseDelayMs,
    capMs: Math.max(baseDelayMs, clamp(input?.capMs, 100, 120_000, DEFAULT_RECONNECT.capMs)),
  };
}
