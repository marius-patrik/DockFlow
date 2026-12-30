import { commentCounts } from '../slide-comments-text';
import type { SlideDeck } from '../slide-model';
import { accessibilityCheck } from './accessibility-check';
import { checkSpelling } from './check-spelling';
import { compatibilityCheck } from './compatibility-check';
import { detectLanguage } from './detect-language';
import { editorCheck } from './editor-check';
import { inspectDocument } from './inspect-document';
import { normalizeReviewSettings } from './normalize-review-settings';
import { reviewStatistics } from './review-statistics';
import { reviewTexts } from './review-texts';

export function reviewSummary(deck: SlideDeck) {
  const s = normalizeReviewSettings(deck.reviewSettings);
  const accessibility = accessibilityCheck(deck);
  return {
    statistics: reviewStatistics(deck),
    spellingIssues: checkSpelling(deck).length,
    accessibility: {
      errors: accessibility.filter((i) => i.level === 'error').length,
      warnings: accessibility.filter((i) => i.level === 'warning').length,
      tips: accessibility.filter((i) => i.level === 'tip').length,
    },
    comments: commentCounts(deck),
    pendingRevisions: deck.reviewRevisions.filter((r) => r.status === 'pending').length,
    proofingLanguage: s.proofingLanguage,
    detectedLanguage: s.detectLanguage
      ? detectLanguage(
          reviewTexts(deck)
            .map((t) => t.text)
            .join(' '),
        )
      : s.proofingLanguage,
    editorScores: editorCheck(deck).scores,
    compatibilityWarnings: compatibilityCheck(deck),
    inspect: inspectDocument(deck),
  };
}
