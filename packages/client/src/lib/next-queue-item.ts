import { shuffleOrder } from './shuffle-order';
import { clamp, type LoopMode } from './video-playback-depth';

export function nextQueueItem(input: {
  length: number;
  index: number;
  loop: LoopMode;
  shuffle: boolean;
  seed?: number | undefined;
  history?: number[] | undefined;
}): { index: number | null; reason: string } {
  const length = Math.max(0, Math.floor(clamp(input.length, 0, 100_000, 0)));
  if (length === 0) return { index: null, reason: 'queue empty' };
  const index = Math.floor(clamp(input.index, 0, length - 1, 0));
  if (input.loop === 'one') return { index, reason: 'loop one' };
  if (input.shuffle && length > 1) {
    const order = shuffleOrder(length, index, input.seed ?? 1);
    const played = new Set([...(input.history ?? []), index]);
    const candidate = order.find((i) => !played.has(i));
    if (candidate !== undefined) return { index: candidate, reason: 'shuffle' };
    if (input.loop === 'all') {
      const again = order.find((i) => i !== index) ?? index;
      return { index: again, reason: 'shuffle reshuffled (loop all)' };
    }
    return { index: null, reason: 'shuffle exhausted' };
  }
  if (index + 1 < length) return { index: index + 1, reason: 'next' };
  if (input.loop === 'all') return { index: 0, reason: 'loop all' };
  return { index: null, reason: 'end of queue' };
}
