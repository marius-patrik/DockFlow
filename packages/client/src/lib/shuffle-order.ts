import { clamp } from './video-playback-depth';

/** Deterministic seeded shuffle (mulberry32); current item stays first. */
export function shuffleOrder(length: number, currentIndex: number, seed: number): number[] {
  const count = Math.max(0, Math.floor(clamp(length, 0, 100_000, 0)));
  const order = Array.from({ length: count }, (_, i) => i);
  let state = (Math.floor(clamp(seed, 0, 2 ** 31, 1)) || 1) >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j] as number, order[i] as number];
  }
  const current = Math.floor(clamp(currentIndex, 0, Math.max(0, count - 1), 0));
  const at = order.indexOf(current);
  if (at > 0) {
    order.splice(at, 1);
    order.unshift(current);
  }
  return order;
}
