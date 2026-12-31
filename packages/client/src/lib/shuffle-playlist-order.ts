/** Deterministic seeded shuffle (mulberry32) so a materialised shuffle
 * order is reproducible and testable; the playing entry can stay put. */
export function shufflePlaylistOrder<T>(
  items: T[],
  seed: number,
  keepIndex: number | null = null,
): T[] {
  let state = seed >>> 0 || 1;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const kept =
    keepIndex !== null && keepIndex >= 0 && keepIndex < items.length ? items[keepIndex] : undefined;
  const rest = items.filter((_, index) => index !== keepIndex);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const a = rest[i];
    const b = rest[j];
    if (a !== undefined && b !== undefined) {
      rest[i] = b;
      rest[j] = a;
    }
  }
  return kept === undefined ? rest : [kept, ...rest];
}
