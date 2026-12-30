/**
 * Word-form variants for "Find all word forms": the query stem with
 * the common English inflections (plural, past, -ing, comparative…)
 * plus the irregular-ish e-drop / y→i / consonant-doubling rules.
 * Deliberately a generator, not a dictionary: it over-generates
 * candidates and the document decides which ones exist.
 */
export function wordForms(word: string): string[] {
  const base = word.trim();
  if (!base) return [];
  const lower = base.toLowerCase();
  const stems = new Set<string>([lower]);
  if (lower.endsWith('e')) stems.add(lower.slice(0, -1));
  if (lower.endsWith('y')) stems.add(`${lower.slice(0, -1)}i`);
  const lastTwo = lower.slice(-2);
  if (/[^aeiou][aeiou][^aeiouwxy]$/.test(lower) && lastTwo.length === 2) {
    stems.add(lower + (lower[lower.length - 1] as string));
  }
  const suffixes = ['', 's', 'es', 'd', 'ed', 'ing', 'er', 'ers', 'est', 'ly', 'ies', 'ied'];
  const forms = new Set<string>();
  for (const stem of stems) {
    for (const suffix of suffixes) forms.add(stem + suffix);
  }
  forms.add(lower);
  return [...forms].sort((a, b) => b.length - a.length);
}
