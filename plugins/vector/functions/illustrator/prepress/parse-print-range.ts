/** Parse a print range like "1, 3-5, 8" against an artboard count (§21). */
export function parsePrintRange(range: string, count: number): number[] {
  if (!range.trim() || range.trim().toLowerCase() === 'all')
    return Array.from({ length: count }, (_, i) => i);
  const picked = new Set<number>();
  for (const part of range.split(',')) {
    const match = part.trim().match(/^(\d+)\s*(?:-\s*(\d+))?$/);
    if (!match) continue;
    const from = Number(match[1]);
    const to = match[2] ? Number(match[2]) : from;
    for (let n = Math.min(from, to); n <= Math.max(from, to); n++) {
      if (n >= 1 && n <= count) picked.add(n - 1);
    }
  }
  return [...picked].sort((a, b) => a - b);
}
