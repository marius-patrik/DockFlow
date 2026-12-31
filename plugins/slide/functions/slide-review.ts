/** Review engine (slice 20, §10): spelling, thesaurus, statistics,
 * accessibility, Smart Lookup, translate, language, comments nav,
 * compare/revisions, ink, restrict editing, proofing, Editor pane,
 * compatibility/inspect. Pure; built-in dictionaries/glossaries. */

/** Split into declaration parts under ./slide-review/ so no single file is a god-file. */
export { accessibilityCheck } from './slide-review/accessibility-check';
export { addAutoCorrect } from './slide-review/add-auto-correct';
export { addToDictionary } from './slide-review/add-to-dictionary';
export { applyAutoCorrect } from './slide-review/apply-auto-correct';
export { canEditReview } from './slide-review/can-edit-review';
export { changeSpelling } from './slide-review/change-spelling';
export { checkSpelling } from './slide-review/check-spelling';
export { cleanDocument } from './slide-review/clean-document';
export { compareDecks } from './slide-review/compare-decks';
export { compatibilityCheck } from './slide-review/compatibility-check';
export { deleteReviewComment } from './slide-review/delete-review-comment';
export { deleteReviewInk } from './slide-review/delete-review-ink';
export { detectLanguage } from './slide-review/detect-language';
export { editorCheck } from './slide-review/editor-check';
export { endReview } from './slide-review/end-review';
export { fixReadingOrder } from './slide-review/fix-reading-order';
export { ignoreWord } from './slide-review/ignore-word';
export { inspectDocument } from './slide-review/inspect-document';
export { newReviewComment } from './slide-review/new-review-comment';
export { nextComment } from './slide-review/next-comment';
export { normalizeReviewSettings } from './slide-review/normalize-review-settings';
export { REVIEW_LANGUAGES } from './slide-review/part-01';
export { resolveAllRevisions } from './slide-review/resolve-all-revisions';
export { resolveRevision } from './slide-review/resolve-revision';
export { reviewCatalogue } from './slide-review/review-catalogue';
export { reviewStatistics } from './slide-review/review-statistics';
export { reviewSummary } from './slide-review/review-summary';
export { reviewTexts } from './slide-review/review-texts';
export { setAltText } from './slide-review/set-alt-text';
export { startCompare } from './slide-review/start-compare';
export { thesaurusLookup } from './slide-review/thesaurus-lookup';
export { translateDeck } from './slide-review/translate-deck';
export { translateText } from './slide-review/translate-text';
