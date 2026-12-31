import { type SpellFinding, type VectorLocale, WORDLISTS } from './i18n';

function editDistance(a: string, b: string): number {
  const rows: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [
    i,
    ...Array.from({ length: b.length }, () => 0),
  ]);
  const firstRow = rows[0] ?? [];
  for (let j = 0; j <= b.length; j += 1) firstRow[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    const row = rows[i] ?? [];
    const prevRow = rows[i - 1] ?? [];
    for (let j = 1; j <= b.length; j += 1) {
      row[j] = Math.min(
        (prevRow[j] ?? 0) + 1,
        (row[j - 1] ?? 0) + 1,
        (prevRow[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return rows[a.length]?.[b.length] ?? 0;
}

export function spellCheck(
  text: string,
  locale: VectorLocale,
  extraWords: string[] = [],
): SpellFinding[] {
  const dictionary = new Set([...WORDLISTS[locale], ...extraWords.map((w) => w.toLowerCase())]);
  const findings: SpellFinding[] = [];
  for (const match of text.matchAll(/[\p{L}][\p{L}'’-]*/gu)) {
    const word = match[0];
    const lower = word.toLowerCase();
    if (dictionary.has(lower) || /^\p{Lu}/u.test(word)) continue;
    const suggestions = [...dictionary]
      .map((candidate) => ({ candidate, distance: editDistance(lower, candidate) }))
      .filter(({ distance }) => distance <= 2)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 3)
      .map(({ candidate }) => candidate);
    findings.push({ word, index: match.index ?? 0, suggestions });
  }
  return findings;
}
