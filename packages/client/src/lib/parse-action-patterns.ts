/** One pattern per line in the UI; blank lines and duplicates dropped. */
export function parseActionPatterns(text: string): string[] {
  const seen = new Set<string>();
  const patterns: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const pattern = line.trim();
    if (!pattern || pattern.length > 200 || seen.has(pattern)) continue;
    seen.add(pattern);
    patterns.push(pattern);
    if (patterns.length >= 100) break;
  }
  return patterns;
}
