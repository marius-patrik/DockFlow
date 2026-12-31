export function ageInDays(lastCommitAt: string | null, now: Date): number | null {
  if (!lastCommitAt) return null;
  const then = Date.parse(lastCommitAt);
  if (Number.isNaN(then)) return null;
  return Math.max(0, (now.getTime() - then) / 86_400_000);
}
