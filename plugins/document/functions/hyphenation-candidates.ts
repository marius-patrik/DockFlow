/**
 * Manual hyphenation review: long words in the text with suggested
 * break offsets (vowel-group heuristic; the user accepts/rejects each,
 * accepted breaks become soft hyphens U+00AD).
 */
export function hyphenationCandidates(
  text: string,
  options: { minLength?: number; hyphenateCaps?: boolean } = {},
): Array<{ word: string; index: number; breaks: number[] }> {
  const minLength = options.minLength ?? 8;
  const out: Array<{ word: string; index: number; breaks: number[] }> = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(/[\p{L}]{2,}/gu)) {
    const word = match[0];
    if (word.length < minLength || seen.has(word.toLowerCase())) continue;
    if (!options.hyphenateCaps && word === word.toUpperCase()) continue;
    seen.add(word.toLowerCase());
    const breaks: number[] = [];
    for (let i = 3; i < word.length - 2; i += 1) {
      const before = word[i - 1]?.toLowerCase() ?? '';
      const at = word[i]?.toLowerCase() ?? '';
      const after = word[i + 1]?.toLowerCase() ?? '';
      const vowel = (c: string) => 'aeiouyáéíóúýäëïöüàèìòùâêîôû'.includes(c);
      if (!vowel(before) && vowel(at) && !vowel(after)) breaks.push(i);
    }
    if (breaks.length) out.push({ word, index: match.index ?? 0, breaks });
    if (out.length >= 200) break;
  }
  return out;
}
