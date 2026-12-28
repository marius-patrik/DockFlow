# Document slice 26 — §9 Review session (largest implementable open section)

Stacked on slice 25 (§1). §22 has more open boxes (40) but they are
documented format gaps; §9 Review (32 open) is the largest section with
implementable surface. Form follows function.

## Contract

Pure engine `src/lib/document/review-session.ts` (no server/db imports,
junk-tolerant normalisation, old saves stay valid):

- `detectProofingLanguage(text)` — stopword + diacritic scoring for
  en/cs/sk/de/fr/es, returns language + confidence; unknown → `und`.
- `ProofingSessionOptions` extends the review proofing model: per-language
  grammar rule toggles (`disabledRules: Record<lang, rule[]>`), proofing
  language per selection (`selectionLanguage`), do-not-check runs
  (`noProofRuns: paragraph[]`), frequently-confused-words toggle.
- `runProofingCheck(paragraphs, options, scope)` — scope document /
  selection (paragraph range) / recheck (clears ignore-all for the run);
  wraps `analyzeProofing`, applies options + rule toggles + no-proof runs
  + exclude-dictionary hits as spelling issues.
- `applyProofingAction(issue, action, options)` — ignore / ignore-all /
  add-to-dictionary / change / change-all state transitions; change-all
  returns every occurrence span in the paragraphs.
- `adjacentRevisionIndex(revisions, current, direction)` — previous/next
  change navigation, wrapping.
- `TrackChangesDisplay` options: insertion/deletion/formatting display,
  balloons vs inline, deterministic `authorColour(author)`.
- `settleComparedRevision(revisions, id, action)` — accept/reject inside a
  compare/combine result set.
- `splitReadAloudSentences(text)` + `ReadAloudSettings` (rate, voice name,
  highlight word/sentence) for the speechSynthesis surface.
- `translateGlossary(text, from, to)` — deterministic word glossary
  en/cs/sk/de/fr/es for selection/document + mini-translator; unknown
  words pass through marked, never invented.
- Protection session: `startProtection(settings, password)` /
  `stopProtection(settings, password)` with a non-cryptographic gate hash
  (document-level UX gate, stated honestly), editable-range + allowed-style
  editing helpers, block-author list.

UI: Review bar gains a Proofing tab (check document/selection, recheck,
issue list with ignore/ignore-all/add/change/change-all, options toggles,
exclude dictionary, language detect/set, read aloud controls, translate
selection/document + mini-translator, accessibility summary) and Tracking
additions (prev/next change, display options, compare source panes +
accept/reject in result, restrict-editing pane with allowed styles,
editable ranges, start/stop protection). EN/CS/SK keys together.
Server: `document.review.sessionCatalogue` procedure (auto-MCP).

Honest opens stay open: ML grammar, full dictionary, ink comments,
comments in headers/footnotes, docx revision round-trip, print markup.
