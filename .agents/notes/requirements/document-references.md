# Document requirements — §7 References

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in [document.md](document.md)
(§7 References). No profile special cases.

## Model (Tiptap JSON, no schema migration)

Reference objects are ordinary editor nodes, so they persist in the
document state, mirror, and export paths that already exist:

- `documentToc` (block atom): `options` JSON attr — style
  (classic/distinct/fancy/modern/simple), levels 1–9, showPageNumbers,
  rightAlign, leader (dots/dashes/line/none), hyperlinks, format.
  Entries are derived from headings + TC marks at render/update time;
  the node stores options only, never a stale copy.
- `footnoteReference` (inline atom): `id`, `kind` (footnote/endnote),
  `text`, `customMark`. Numbering is derived from document order.
- `documentCaption` (block atom): `label`, `text`, `position`,
  `numberFormat`, `includeChapter`, `chapterSeparator`, `excludeLabel`.
  Number derived from order among same-label captions.
- `citation` (inline atom): `sourceId`, `pages`, `suppressAuthor`,
  `suppressYear`, `suppressTitle`, `prefix`, `suffix`, plus the full
  `source` record so the document is self-contained (Word stores
  sources in document XML; here the citation carries its source and
  the Source Manager edits the union).
- `documentBibliography` (block atom): `style`, `title`
  (Bibliography / Works Cited / References). Entries derived from
  cited sources, formatted per style.
- `indexMark` (inline atom): `main`, `sub`, `crossReference`,
  `pageRange`. `documentIndex` (block atom): type, columns, language,
  sort, rightAlign, leader. Entries derived from marks.
- `authorityMark` (inline atom): `category`, `longCitation`,
  `shortCitation`. `documentAuthorities` (block atom): categories,
  leader, passim. Entries derived from marks.

## Engine (`packages/client/src/lib/document/references.ts`, pure)

- Heading/TC collection, TOC entry building (levels, formats);
  `toc-field.ts` TOC/TC field instructions (`\t` style→level,
  `\o`/`\u` outline levels, `\f`/`\l` table-entry fields, TC
  `\f`/`\l`/`\n`) with entry collection and named refusal/losses.
  update = re-derive (page numbers only vs entire table is a no-op
  distinction in a derived model; both refresh).
- Footnote/endnote collect, renumber formats (decimal, roman, letter,
  symbol sequence), convert kind, delete = remove node, custom marks.
- Note navigation (`lib/document/note-navigation.ts`): document-order
  entries with child-index jump paths, marks and anchor context;
  next/previous stepping by note id or cursor path (kind filter,
  optional wrap, named refusals for unknown/duplicate ids and
  malformed paths); notes-pane rows/counts with diacritics-insensitive
  search and selection state. Bar/pane rendering consumes the model.
- Separator editing (`lib/document/note-separators.ts`): per-kind
  separator / continuation separator / continuation notice sets where
  a present-but-empty field is a deleted separator (preserved) and a
  missing field takes the default; set/reset/reset-all edits with
  named refusals (overlong, control characters, multi-line notice,
  unknown field/kind); page render plan (separator above fresh
  notes, continuation separator above carried-over notes, notice
  below notes that continue); DOCX special-note entries (id -1/0/1)
  round-trip including deleted separators; bridge into `NoteOptions`
  for render/export consumers. Bar editing UI consumes the model.
- Footnote/endnote options per kind (`note-options.ts`): kind-valid
  locations (footnote page-bottom/below-text, endnote
  end-of-section/end-of-document), layout columns 1–4 or
  match-section, number format, start-at, restart
  continuous/each-section (footnotes also each-page); strict dialog
  edits with whole-document/this-section scope and named refusals;
  numbering assignment honouring restart boundaries (missing boundary
  data named, numbering continues) and custom marks excluded from the
  sequence; bridge to the legacy combined `NoteOptions` with named
  coercions/losses; OOXML sectPr `footnotePr`/`endnotePr`
  serialise/parse round-trip (layout columns have no notePr
  representation and are a named loss).
- Caption numbering incl. chapter prefix, table-of-figures entries.
- Cross-reference to caption: `captionCrossReferenceTargets` +
  `collectAllCrossReferenceTargets` (merged with links.ts targets in
  document order); Links bar picker/follow and server
  `document.insert.crossReferences` consume the merged collector.
- AutoCaption (`document/auto-caption.ts`, pure): per-object-type
  rules (table/picture/equation/chart/shape/smartart/text-box/
  ole-object; unchecked defaults, Word label/position per type),
  junk-tolerant normalise, named refusals, and sibling caption
  insert above/below the object with derived numbering and an
  already-captioned guard. Dialog + insert-path wiring pending.
- Caption cross-references (`caption-cross-references.ts`): targets
  derived from caption nodes (custom labels, chapter/format-aware
  number display, stable `id` anchor when present else positional
  label+number), Word insert modes (entire caption / label and
  number / caption text / above-below), refresh re-derives display
  after renumbering and names a deleted caption's reference broken.
- Source records (book/journal/website/report/conference/film/other),
  placeholder sources, citation formatting + bibliography formatting
  for APA, MLA, Chicago, Harvard, IEEE, Turabian.
- Citation edit + static-text convert (`citation-edit.ts`): junk-tolerant
  option normalisation (pages, suppress author/year/title, prefix,
  suffix, style), edit selected (by index/source id) or all citations
  in a cloned document, convert selected/all citation nodes to plain
  text nodes with options applied and IEEE numbers by first-citation
  order; converted citations no longer feed the bibliography. The
  citation node renders through the same display-text path, so stored
  options are what the editor shows. References-bar controls for
  edit/convert are the remaining §7 clause in document.md.
- Index entry building (main/sub, cross-reference, page range),
  sorting with diacritics folding. Mark all occurrences
  (`index-mark-all.ts`): inserts an `indexMark` after every
  occurrence of a term in the document text — whole-word by default,
  case/diacritics-insensitive unless opted in, code blocks skipped,
  text/marks preserved, input unmutated, re-running idempotent
  (already-marked occurrences reported as skipped); concordance
  AutoMark applies `term`, `term<TAB>main` and `term<TAB>main:sub`
  lines in file order with duplicates collapsed. References-bar
  controls for mark-all are the remaining §7 clause in document.md.
  for APA, MLA, Chicago, Harvard, IEEE, Turabian.
- Static-text convert (`document/citation-static.ts`): live citation
  atoms become ordinary text nodes (all, or selected by source id /
  occurrence; style override over node style; IEEE numbers by
  first-citation order; marks preserved; input unmutated;
  bibliography blocks counted so callers can warn).
- Index entry building (main/sub, cross-reference, page range,
  mark-all-occurrences over text, concordance AutoMark), sorting
  with diacritics folding.
- Table of authorities building (category grouping, passim when a
  citation appears on 5+ pages — page data estimated, see below).
- Junk-repair normalisers for every options/record shape.
- Footnote/endnote text + reference styles (`note-styles.ts`): Word
  defaults (10pt note text, superscript reference inheriting size),
  independent footnote/endnote styles, strict dialog edits refused by
  name, direct per-note overrides over the style, CSS projection and
  OOXML `FootnoteText`/`FootnoteReference`/`EndnoteText`/
  `EndnoteReference` style-definition round-trip. Editor wiring remains.
- XE field round-trip (`references-xe-field.ts`, pure): serialize/parse
  the Word index-entry instruction (`XE "Main:Sub" \t \r \f \b \i \y`),
  convert to/from editor `indexMark` attrs with field-only pieces
  (bookmark, type, bold/italic page number, yomi) reported as named
  losses. Panel/export wiring remains open in document.md §7.

Page numbers: the editor has no pagination engine, so editor-side
entries show no page numbers unless hyperlinks mode is on; Typst
export emits real `#outline`, `#footnote`, figure captions and
`#bibliography`-style generated lists, so PDF page numbers are real.
Index/TOA page refs in Typst are emitted as generated lists without
page numbers (stated in parity annotations).

- Researcher / Smart Lookup engine (`researcher.ts`, pure): query
  normalisation + DOI/ISBN/URL detection, provider catalogue by lookup
  kind, result junk-repair/dedupe/rank/group, result→`SourceRecord`
  (citable providers only), quote/citation/link/text insert plans and
  MRU history. Provider search and the pane UI remain open (§7).

## Server (`document.references.*`, auto-MCP)

`catalogue` (styles/formats/labels), `analyse` (doc JSON → TOC,
notes, captions, sources, index, authorities), `formatCitation`,
`bibliography`, `convertNotes`, `markAll` (concordance over doc).

## UI

References toolbar submenu + `DocumentReferencesBar` with tabs:
Contents, Footnotes, Citations, Captions, Index, Authorities.
EN/CS/SK strings. No profile special cases; no new dependencies.

## Verification

Unit tests for the engine; bun-build panel/server; real Typst compile
of a document with TOC + footnote + caption + bibliography.
