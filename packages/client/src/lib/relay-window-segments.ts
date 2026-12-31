import { clamp } from './video-streaming-clamp';

/** Relay HLS window (2 s segments) implied by a network cache setting. */
export function relayWindowSegments(cacheMs: number): number {
  return Math.min(30, Math.max(3, Math.ceil(clamp(cacheMs, 0, 60_000, 1000) / 2000) + 3));
}
