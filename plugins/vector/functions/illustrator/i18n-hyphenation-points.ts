import { type VectorLocale, VOWELS } from './i18n';

/** Syllable hyphenation points (indices after which a break may occur). */
export function hyphenationPoints(word: string, locale: VectorLocale): number[] {
  void locale; // EN/CS/SK share the vowel-group rule at this depth
  const lower = word.toLowerCase();
  if (lower.length < 5) return [];
  const points: number[] = [];
  let seenVowel = false;
  for (let i = 2; i < lower.length - 2; i += 1) {
    const prev = lower[i - 1];
    const here = lower[i];
    if (prev === undefined || here === undefined) continue;
    if (VOWELS.includes(prev)) seenVowel = true;
    // Break before a consonant that starts the next syllable (V-CV).
    if (seenVowel && !VOWELS.includes(here) && VOWELS.includes(lower[i + 1] ?? '')) {
      if (points.length === 0 || i - (points[points.length - 1] ?? 0) >= 2) points.push(i);
      seenVowel = false;
    }
  }
  return points;
}
