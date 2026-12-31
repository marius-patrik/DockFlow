import { VOWELS } from './text';

/** Candidate break offsets inside a word (after a vowel group, ≥2 chars each side). */
export function hyphenationPoints(word: string, language = 'en'): number[] {
  const vowels = VOWELS[language.slice(0, 2)] ?? VOWELS.en ?? 'aeiouyAEIOUY';
  const points: number[] = [];
  for (let i = 2; i < word.length - 1; i++) {
    const prevVowel = vowels.includes(word.charAt(i - 1));
    const curVowel = vowels.includes(word.charAt(i));
    // break before a consonant that follows a vowel: "hy-phen", "do-bry"
    if (prevVowel && !curVowel && i >= 2 && word.length - i >= 2) points.push(i);
  }
  return points;
}
