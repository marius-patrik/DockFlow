/** Review engine (slice 20, §10): spelling, thesaurus, statistics,
 * accessibility, Smart Lookup, translate, language, comments nav,
 * compare/revisions, ink, restrict editing, proofing, Editor pane,
 * compatibility/inspect. Pure; built-in dictionaries/glossaries. */

/** Split into declaration parts under ./slide-review/ so no single file is a god-file. */
export {
  normalizeReviewSettings,
  REVIEW_LANGUAGES,
  reviewCatalogue,
  reviewTexts,
  reviewWords,
  spellingSuggestions,
  checkSpelling,
  changeSpelling,
  ignoreWord,
  addToDictionary,
  addAutoCorrect,
  applyAutoCorrect,
  thesaurusLookup,
  reviewStatistics,
  contrastRatio,
  accessibilityCheck,
  setAltText,
  fixReadingOrder,
  translateText,
  translateDeck,
  detectLanguage,
  commentRefs,
  nextComment,
  newReviewComment,
  deleteReviewComment,
} from './slide-review/part-01';
export type {
  ReviewText,
  SpellingIssue,
  AccessibilityIssue,
  CommentRef,
} from './slide-review/part-01';
export {
  compareDecks,
  startCompare,
  resolveRevision,
  resolveAllRevisions,
  endReview,
  deleteReviewInk,
  canEditReview,
  editorCheck,
  compatibilityCheck,
  inspectDocument,
  cleanDocument,
  reviewSummary,
} from './slide-review/part-02';
export type { EditorIssue } from './slide-review/part-02';
