/** Deterministic two-stop gradient hues from a title (stable per share). */
export function shareCardHues(seed: string): { from: number; to: number } {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  const from = hash % 360;
  return { from, to: (from + 60) % 360 };
}
