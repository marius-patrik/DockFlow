/** Priority cycling over overlapping hits (long-press list order). */
export function cycleHit(hits: string[], current: string | null): string | null {
  if (hits.length === 0) return null;
  const index = current ? hits.indexOf(current) : -1;
  return hits[(index + 1) % hits.length] ?? null;
}
