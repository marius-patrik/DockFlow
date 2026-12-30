import type { RepeatMode } from './video-playlist';

/** Next queue index honouring repeat, shuffle order and the
 * skip-watched option. `order` is the materialised play order (queue
 * indices); sequential when omitted. Returns null at the end. */
export function nextPlayIndex(input: {
  length: number;
  current: number;
  repeat: RepeatMode;
  order?: number[] | undefined;
  watched?: boolean[] | undefined;
  skipWatched?: boolean | undefined;
}): number | null {
  const { length, current, repeat } = input;
  if (length === 0) return null;
  if (repeat === 'one') return current >= 0 && current < length ? current : 0;
  const order =
    input.order && input.order.length === length
      ? input.order
      : Array.from({ length }, (_, i) => i);
  const pos = order.indexOf(current);
  const steps = repeat === 'all' ? length : length - pos - 1;
  for (let step = 1; step <= steps; step++) {
    const candidate = order[(pos + step) % length];
    if (candidate === undefined) continue;
    if (input.skipWatched && input.watched?.[candidate]) continue;
    return candidate;
  }
  return null;
}
