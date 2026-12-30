import { STOPWORDS } from './part-01';
import { reviewWords } from './review-words';

export function detectLanguage(text: string): string {
  const words = reviewWords(text.toLowerCase());
  let best = 'en';
  let bestScore = -1;
  for (const [lang, stops] of Object.entries(STOPWORDS)) {
    const score = words.filter((w) => stops.includes(w)).length;
    if (score > bestScore) {
      best = lang;
      bestScore = score;
    }
  }
  return best;
}
