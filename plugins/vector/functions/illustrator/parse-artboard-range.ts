/** Range syntax: "all", "1", "1-3", "1,3", "1, 3-5" (1-based). */
export function parseArtboardRange(text: string, count: number): number[] {
  const trimmed = text.trim().toLowerCase();
  if (!trimmed || trimmed === 'all') return Array.from({ length: count }, (_, i) => i);
  const result = new Set<number>();
  for (const part of trimmed.split(',')) {
    const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) continue;
    const from = Number(match[1]);
    const to = match[2] ? Number(match[2]) : from;
    for (let n = Math.min(from, to); n <= Math.max(from, to); n++)
      if (n >= 1 && n <= count) result.add(n - 1);
  }
  return [...result].sort((a, b) => a - b);
}
