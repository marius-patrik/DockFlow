import type { SlideDeck } from '../slide-model';
import { normalizeReviewSettings } from './normalize-review-settings';
import { COMMON_WORDS, type SpellingIssue } from './part-01';
import { reviewTexts } from './review-texts';
import { reviewWords } from './review-words';
import { spellingSuggestions } from './spelling-suggestions';

export function checkSpelling(deck: SlideDeck): SpellingIssue[] {
  const s = normalizeReviewSettings(deck.reviewSettings);
  if (!s.checkSpelling) return [];
  const known = new Set([
    ...COMMON_WORDS,
    ...s.customDictionary.map((w) => w.toLowerCase()),
    ...s.ignoreAllWords.map((w) => w.toLowerCase()),
  ]);
  const issues: SpellingIssue[] = [];
  for (const entry of reviewTexts(deck))
    for (const word of reviewWords(entry.text)) {
      const lower = word.toLowerCase();
      if (word.length < 3 || known.has(lower) || /^[A-Z]{2,}$/.test(word)) continue;
      issues.push({
        word,
        slideIndex: entry.slideIndex,
        shapeId: entry.shapeId,
        source: entry.source,
        suggestions: spellingSuggestions(word),
      });
    }
  return issues.slice(0, 500);
}
