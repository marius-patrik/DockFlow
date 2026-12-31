import { DAY_UNITS } from '@dockflow/plugin-music/functions/music-automation';

export function periodDays(folded: string, match: RegExpMatchArray): number | null {
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const tail = folded.slice(
    (match.index ?? 0) + match[0].length,
    (match.index ?? 0) + match[0].length + 24,
  );
  for (const [pattern, factor] of DAY_UNITS) {
    if (pattern.test(tail)) return Math.round(amount * factor);
  }
  return Math.round(amount);
}
