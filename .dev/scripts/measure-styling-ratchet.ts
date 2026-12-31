import { COUNT_PATTERNS, DISTINCT_PATTERNS } from './styling-ratchet';

export function measureStylingRatchet(texts: Iterable<string>): Record<string, number> {
  const counts: Record<string, number> = Object.fromEntries(
    [...Object.keys(COUNT_PATTERNS), ...Object.keys(DISTINCT_PATTERNS)].map((k) => [k, 0]),
  );
  const distinct = new Map<string, Set<string>>(
    Object.keys(DISTINCT_PATTERNS).map((k) => [k, new Set()]),
  );
  for (const text of texts) {
    // Drop comment lines, then match whole-text (per-line matching
    // over ~2k files is needlessly slow under parallel load).
    const body = text
      .split('\n')
      .filter((line) => {
        const trimmed = line.trimStart();
        return !(trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*'));
      })
      .join('\n');
    for (const [name, re] of Object.entries(COUNT_PATTERNS)) {
      counts[name] = (counts[name] ?? 0) + (body.match(re)?.length ?? 0);
    }
    for (const [name, re] of Object.entries(DISTINCT_PATTERNS)) {
      for (const match of body.matchAll(re)) {
        distinct.get(name)?.add(match[1]!);
      }
    }
  }
  for (const [name, values] of distinct) counts[name] = values.size;
  return counts;
}
