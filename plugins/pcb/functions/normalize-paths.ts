/** Trim, drop empties, dedupe keeping first, cap count and length. */
export function normalizePaths(paths: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of paths) {
    const path = raw.trim().slice(0, 1024);
    if (!path || seen.has(path)) continue;
    seen.add(path);
    out.push(path);
    if (out.length >= 64) break;
  }
  return out;
}
