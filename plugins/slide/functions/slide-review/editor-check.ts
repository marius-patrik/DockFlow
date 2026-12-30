import type { SlideDeck } from '../slide-model';
import { checkSpelling } from './check-spelling';
import { normalizeReviewSettings } from './normalize-review-settings';
import { type EditorIssue, FILLER, INFORMAL } from './part-02';
import { reviewTexts } from './review-texts';
import { reviewWords } from './review-words';

export function editorCheck(deck: SlideDeck): {
  issues: EditorIssue[];
  scores: Record<string, number>;
} {
  const s = normalizeReviewSettings(deck.reviewSettings);
  const issues: EditorIssue[] = [];
  for (const issue of checkSpelling(deck))
    issues.push({
      kind: 'spelling',
      slideIndex: issue.slideIndex,
      message: `Possible spelling: ${issue.word}`,
      excerpt: issue.word,
    });
  for (const entry of reviewTexts(deck)) {
    const text = entry.text;
    if (s.checkGrammar) {
      if (/ {2,}/.test(text))
        issues.push({
          kind: 'grammar',
          slideIndex: entry.slideIndex,
          message: 'Double space',
          excerpt: text.slice(0, 80),
        });
      if (/\s[,.!?;:]/.test(text))
        issues.push({
          kind: 'grammar',
          slideIndex: entry.slideIndex,
          message: 'Space before punctuation',
          excerpt: text.slice(0, 80),
        });
      if (s.checkRepeatedWords) {
        const repeated = /\b(\p{L}+)\s+\1\b/iu.exec(text);
        if (repeated)
          issues.push({
            kind: 'grammar',
            slideIndex: entry.slideIndex,
            message: `Repeated word: ${repeated[1]}`,
            excerpt: repeated[0],
          });
      }
      const lowerStart = /(?:^|[.!?]\s+)([a-z])/.exec(text);
      if (lowerStart)
        issues.push({
          kind: 'grammar',
          slideIndex: entry.slideIndex,
          message: 'Sentence starts lowercase',
          excerpt: text.slice(0, 80),
        });
    }
    if (s.editorClarity)
      for (const sentence of text.split(/[.!?]+/))
        if (reviewWords(sentence).length > 25)
          issues.push({
            kind: 'clarity',
            slideIndex: entry.slideIndex,
            message: 'Long sentence (over 25 words)',
            excerpt: sentence.trim().slice(0, 80),
          });
    if (s.editorConciseness)
      for (const filler of FILLER)
        if (text.toLowerCase().includes(filler))
          issues.push({
            kind: 'conciseness',
            slideIndex: entry.slideIndex,
            message: `Filler phrase: ${filler}`,
            excerpt: filler,
          });
    if (s.editorFormality)
      for (const word of INFORMAL)
        if (text.toLowerCase().includes(word))
          issues.push({
            kind: 'formality',
            slideIndex: entry.slideIndex,
            message: `Informal wording: ${word}`,
            excerpt: word,
          });
  }
  const kinds = ['spelling', 'grammar', 'clarity', 'conciseness', 'formality'] as const;
  const scores: Record<string, number> = {};
  for (const kind of kinds)
    scores[kind] = Math.max(0, 100 - issues.filter((i) => i.kind === kind).length * 10);
  scores.overall = Math.round(kinds.reduce((n, k) => n + (scores[k] ?? 0), 0) / kinds.length);
  return { issues: issues.slice(0, 500), scores };
}
