/** Promote/demote an outline block level (heading 1-9, 10 = body). */
export function outlineLevelAfter(level: number, delta: -1 | 1): number {
  const current = level === 0 ? 10 : level;
  const next = Math.min(10, Math.max(1, current + delta));
  return next === 10 ? 0 : next;
}
