import type { PaletteUsageEntry } from './palette-usage';

/**
 * Ranking boost from frecency: frequency counts logarithmically, recency
 * decays with a one-week half-life. Bounded so a strong fuzzy match always
 * beats a weak-but-frequent one.
 */
export function frecencyBoost(
  entry: PaletteUsageEntry | undefined,
  now: number = Date.now(),
): number {
  if (!entry) return 0;
  const ageMs = Math.max(now - entry.lastUsedAt, 0);
  const recency = 0.5 ** (ageMs / (7 * 24 * 60 * 60 * 1000));
  return Math.min(Math.log2(entry.count + 1) * 12, 48) * (0.35 + 0.65 * recency);
}
