/** Review engine (slice 20, §10): spelling, thesaurus, statistics,
 * accessibility, Smart Lookup, translate, language, comments nav,
 * compare/revisions, ink, restrict editing, proofing, Editor pane,
 * compatibility/inspect. Pure; built-in dictionaries/glossaries. */

export type {
  AccessibilityIssue,
  CommentRef,
  ReviewText,
  SpellingIssue,
} from './slide-review/part-01';
/** Split into declaration parts under ./slide-review/ so no single file is a god-file. */
export {
  accessibilityCheck,
  addAutoCorrect,
  addToDictionary,
  applyAutoCorrect,
  changeSpelling,
  checkSpelling,
  commentRefs,
  contrastRatio,
  deleteReviewComment,
  detectLanguage,
  fixReadingOrder,
  ignoreWord,
  newReviewComment,
  nextComment,
  normalizeReviewSettings,
  REVIEW_LANGUAGES,
  reviewCatalogue,
  reviewStatistics,
  reviewTexts,
  reviewWords,
  setAltText,
  spellingSuggestions,
  thesaurusLookup,
  translateDeck,
  translateText,
} from './slide-review/part-01';
export type { EditorIssue } from './slide-review/part-02';
export {
  canEditReview,
  cleanDocument,
  compareDecks,
  compatibilityCheck,
  deleteReviewInk,
  editorCheck,
  endReview,
  inspectDocument,
  resolveAllRevisions,
  resolveRevision,
  reviewSummary,
  startCompare,
} from './slide-review/part-02';
