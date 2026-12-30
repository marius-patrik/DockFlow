import { DIACRITICS, type ProofingLanguage, STOPWORDS } from './review-session';

/** Detect proofing language from stopwords + diacritics; unknown → und. */
export function detectProofingLanguage(text: string): {
  language: ProofingLanguage;
  confidence: number;
} {
  const words = text.toLocaleLowerCase().match(/[\p{L}]+/gu) ?? [];
  if (words.length === 0) return { language: 'und', confidence: 0 };
  const scores = new Map<string, number>();
  for (const [lang, stops] of Object.entries(STOPWORDS)) {
    let score = words.filter((w) => stops.includes(w)).length * 2;
    const marks = DIACRITICS[lang] ?? '';
    for (const ch of text.toLocaleLowerCase()) if (marks.includes(ch)) score += 0.5;
    scores.set(lang, score);
  }
  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  const [best, bestScore] = ranked[0] ?? ['und', 0];
  if (bestScore <= 0) return { language: 'und', confidence: 0 };
  const total = ranked.reduce((sum, [, s]) => sum + s, 0);
  return {
    language: best as ProofingLanguage,
    confidence: Math.round((bestScore / Math.max(total, 1)) * 100) / 100,
  };
}
