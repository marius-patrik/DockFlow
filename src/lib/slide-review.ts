/** Review engine (slice 20, §10): spelling, thesaurus, statistics,
 * accessibility, Smart Lookup, translate, language, comments nav,
 * compare/revisions, ink, restrict editing, proofing, Editor pane,
 * compatibility/inspect. Pure; built-in dictionaries/glossaries. */

/** Split into declaration parts under ./slide-review/ so no single file is a god-file. */
export {
  accessibilityCheck,
  addAutoCorrect,
  addToDictionary,
  applyAutoCorrect,
  changeSpelling,
  checkSpelling,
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
  setAltText,
  thesaurusLookup,
  translateDeck,
  translateText,
} from './slide-review/part-01';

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
