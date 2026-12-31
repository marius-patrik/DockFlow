import { REVIEW_LANGUAGES } from './part-01';

export function reviewCatalogue() {
  return {
    languages: [...REVIEW_LANGUAGES],
    revisionKinds: ['insertion', 'deletion', 'formatting', 'slide'],
    editorChecks: ['spelling', 'grammar', 'clarity', 'conciseness', 'formality'],
    accessibilityLevels: ['error', 'warning', 'tip'],
  };
}
