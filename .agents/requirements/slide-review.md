# Slide Review (§10, slice 20) <!-- req:slide-review-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning checklist [slide.md](slide.md) §10. Old decks parse unchanged (all fields defaulted). No new dependencies, no profile special cases. <!-- req:slide-review-0002 -->

## Model (`plugins/slide/functions/slide-model.ts`) <!-- req:slide-review-0003 -->

- Deck `reviewSettings` (prefault): proofing language, auto-detect <!-- req:slide-review-0004 -->
  language, check spelling / grammar / contextual spelling / repeated
  words toggles, keep accessibility checker running, show comments,
  hide ink, restrict editing, blocked authors, custom dictionary,
  ignore-all words, AutoCorrect replacements, editor pane toggles
  (clarity / conciseness / formality), compare tracking on/off.
- Deck `reviewRevisions`: merged-change records from Compare <!-- req:slide-review-0005 -->
  (kind insertion/deletion/formatting/slide, slide/shape ids, before /
  after text, author, accepted/rejected/pending).

## Engine (`plugins/slide/functions/slide-review.ts`, pure) <!-- req:slide-review-0006 -->

- `reviewCatalogue`, `normalizeReviewSettings`, `reviewSummary`. <!-- req:slide-review-0007 -->
- Text harvest: every shape text + speaker notes, with slide/shape ids. <!-- req:slide-review-0008 -->
- Spelling: built-in common-word dictionary + custom dictionary + <!-- req:slide-review-0009 -->
  ignore-all; suggestions by edit distance; ignore once/all, add to
  dictionary, change / change all, AutoCorrect entry + apply.
- Thesaurus: built-in synonym/antonym sets, look up, insert/replace. <!-- req:slide-review-0010 -->
- Statistics: words, characters (with/without spaces), paragraphs, <!-- req:slide-review-0011 -->
  slides, notes words, comments.
- Accessibility checker: missing alt text (image/video/chart/table/ <!-- req:slide-review-0012 -->
  smartart/cameo), missing slide title, reading-order (title not
  first), captions missing on media, low-contrast text, tiny text;
  errors/warnings/tips with fix suggestions; alt-text + reading-order
  fix helpers.
- Smart Lookup: local definitions glossary + web-search URL entry. <!-- req:slide-review-0013 -->
- Translate: built-in glossary translation (EN/CS/SK/DE/FR/ES core <!-- req:slide-review-0014 -->
  vocabulary, word-by-word with unknown words preserved), selection or
  whole deck, insert translation as new shape / replace text.
- Language: set proofing language, detect language from stopwords. <!-- req:slide-review-0015 -->
- Comments: new / delete / previous / next navigation over deck <!-- req:slide-review-0016 -->
  comments, show-comments toggle (reuses slice 12 comment model).
- Compare: diff another deck slide-by-slide/shape-by-shape into <!-- req:slide-review-0017 -->
  revisions; accept/reject one/all; End Review accepts all and stops
  tracking.
- Ink review: hide ink toggle, delete ink (ink shapes + recorded <!-- req:slide-review-0018 -->
  strokes) slide/all.
- Restrict editing: toggle + blocked authors list; `canEditReview`. <!-- req:slide-review-0019 -->
- Proofing options + Editor pane: spelling/grammar (repeated words, <!-- req:slide-review-0020 -->
  capitalisation, double spaces, punctuation spacing), clarity
  (long sentences), conciseness (filler phrases), formality
  (contractions/slang) with 0–100 scores.
- Compatibility / inspect entries: format-compatibility warnings and <!-- req:slide-review-0021 -->
  document-inspector findings (comments, notes, hidden slides,
  personal properties) with clean helpers.

## Server (`packages/server/src/presentations.ts`, auto-MCP) <!-- req:slide-review-0022 -->

- `presentations.reviewCatalogue`, `presentations.reviewOp` <!-- req:slide-review-0023 -->
  (settings / spell / change / ignore / dictionary / autocorrect /
  thesaurus / stats / accessibility / translate / language / comments /
  compare / accept / reject / endReview / ink / restrict / editor /
  inspect / summary).

## Panel (`SlideReviewSection`, inspector after Record) <!-- req:slide-review-0024 -->

- Spelling list with ignore/add/change/change-all/AutoCorrect, <!-- req:slide-review-0025 -->
  thesaurus lookup + insert, statistics, accessibility pane with
  fixes, Smart Lookup, translate selection/deck + insert, language
  picker + detect, comments new/delete/prev/next + show toggle,
  compare (paste deck JSON) revisions accept/reject/end review, ink
  hide/delete, restrict editing + blocked authors, proofing options,
  Editor scores, compatibility/inspect entries.
- EN/CS/SK keys for every label. <!-- req:slide-review-0026 -->

## Verification <!-- req:slide-review-0027 -->

Unit tests `.dev/tests/unit/slide-review.test.ts`; smoke checks in `.dev/scripts/slide-smoke.ts`. <!-- req:slide-review-0028 -->

## Preserved contract detail (former plan: slide-review.md; disposition: preserved) <!-- req:slide-review-0029 -->

Contract detail from the former plan that the rows above do not carry <!-- req:slide-review-0030 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### Slide slice 20 contract — Review (§10) <!-- req:slide-review-0031 -->

Off `origin/dev` (slice 19 §9 Record landed). No new dependencies, no <!-- req:slide-review-0032 -->
profile special cases. Old decks parse unchanged (all fields defaulted).

- Spelling/thesaurus/translate use built-in dictionaries/glossaries, <!-- req:slide-review-0033 -->
  not a full proofing service; unknown proper nouns flag until added
  to the custom dictionary.
- Smart Lookup definitions are a local glossary; web results open in <!-- req:slide-review-0034 -->
  the browser, no Insights service.
- Compare merges deck JSON exported from Slide; binary PPTX compare <!-- req:slide-review-0035 -->
  goes through import first.
- Restrict editing is deck-level author blocking, not co-authoring <!-- req:slide-review-0036 -->
  presence locks (§22).
