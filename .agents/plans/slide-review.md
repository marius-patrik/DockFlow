# Slide slice 20 contract — Review (§10)

Off `origin/dev` (slice 19 §9 Record landed). No new dependencies, no
profile special cases. Old decks parse unchanged (all fields defaulted).
Form follows function.

## Model (`plugins/slide/functions/slide-model.ts`)

- Deck `reviewSettings` (prefault): proofing language, auto-detect
  language, check spelling / grammar / contextual spelling / repeated
  words toggles, keep accessibility checker running, show comments,
  hide ink, restrict editing, blocked authors, custom dictionary,
  ignore-all words, AutoCorrect replacements, editor pane toggles
  (clarity / conciseness / formality), compare tracking on/off.
- Deck `reviewRevisions`: merged-change records from Compare
  (kind insertion/deletion/formatting/slide, slide/shape ids, before /
  after text, author, accepted/rejected/pending).

## Engine (`plugins/slide/functions/slide-review.ts`, pure)

- `reviewCatalogue`, `normalizeReviewSettings`, `reviewSummary`.
- Text harvest: every shape text + speaker notes, with slide/shape ids.
- Spelling: built-in common-word dictionary + custom dictionary +
  ignore-all; suggestions by edit distance; ignore once/all, add to
  dictionary, change / change all, AutoCorrect entry + apply.
- Thesaurus: built-in synonym/antonym sets, look up, insert/replace.
- Statistics: words, characters (with/without spaces), paragraphs,
  slides, notes words, comments.
- Accessibility checker: missing alt text (image/video/chart/table/
  smartart/cameo), missing slide title, reading-order (title not
  first), captions missing on media, low-contrast text, tiny text;
  errors/warnings/tips with fix suggestions; alt-text + reading-order
  fix helpers.
- Smart Lookup: local definitions glossary + web-search URL entry.
- Translate: built-in glossary translation (EN/CS/SK/DE/FR/ES core
  vocabulary, word-by-word with unknown words preserved), selection or
  whole deck, insert translation as new shape / replace text.
- Language: set proofing language, detect language from stopwords.
- Comments: new / delete / previous / next navigation over deck
  comments, show-comments toggle (reuses slice 12 comment model).
- Compare: diff another deck slide-by-slide/shape-by-shape into
  revisions; accept/reject one/all; End Review accepts all and stops
  tracking.
- Ink review: hide ink toggle, delete ink (ink shapes + recorded
  strokes) slide/all.
- Restrict editing: toggle + blocked authors list; `canEditReview`.
- Proofing options + Editor pane: spelling/grammar (repeated words,
  capitalisation, double spaces, punctuation spacing), clarity
  (long sentences), conciseness (filler phrases), formality
  (contractions/slang) with 0–100 scores.
- Compatibility / inspect entries: format-compatibility warnings and
  document-inspector findings (comments, notes, hidden slides,
  personal properties) with clean helpers.

## Server (`packages/server/src/presentations.ts`, auto-MCP)

- `presentations.reviewCatalogue`, `presentations.reviewOp`
  (settings / spell / change / ignore / dictionary / autocorrect /
  thesaurus / stats / accessibility / translate / language / comments /
  compare / accept / reject / endReview / ink / restrict / editor /
  inspect / summary).

## Panel (`SlideReviewSection`, inspector after Record)

- Spelling list with ignore/add/change/change-all/AutoCorrect,
  thesaurus lookup + insert, statistics, accessibility pane with
  fixes, Smart Lookup, translate selection/deck + insert, language
  picker + detect, comments new/delete/prev/next + show toggle,
  compare (paste deck JSON) revisions accept/reject/end review, ink
  hide/delete, restrict editing + blocked authors, proofing options,
  Editor scores, compatibility/inspect entries.
- EN/CS/SK keys for every label.

## Honest partials (boxes stay open, annotated)

- Spelling/thesaurus/translate use built-in dictionaries/glossaries,
  not a full proofing service; unknown proper nouns flag until added
  to the custom dictionary.
- Smart Lookup definitions are a local glossary; web results open in
  the browser, no Insights service.
- Compare merges deck JSON exported from Slide; binary PPTX compare
  goes through import first.
- Restrict editing is deck-level author blocking, not co-authoring
  presence locks (§22).
