# Document requirements — Sections, Headers & Footers (§12) <!-- req:document-sections-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-sections-0002 -->
parity state and open clauses live in [document.md](document.md)
(§12 Sections). No profile special cases.

Word section system for the Document panel: one shared engine <!-- req:document-sections-0003 -->
(`packages/client/src/lib/document/sections.ts`), a `sectionBreak` block atom in the
editor, Layout → Breaks controls, and `document.sections.*` tRPC
procedures (auto-projected to MCP).

## Model (Word semantics) <!-- req:document-sections-0004 -->

- A document is a sequence of sections. Each section break node <!-- req:document-sections-0005 -->
  `{ type: 'sectionBreak', attrs: { startType, properties } }` ends
  the section before it and carries that section's properties,
  exactly like Word's `sectPr` in the break paragraph. The final
  section's properties are the document `PageSetup`.
- `startType`: `next-page | continuous | even-page | odd-page` — how <!-- req:document-sections-0006 -->
  the *following* section starts. Changing it moves no content.
- `properties`: per-section overrides over the document setup — <!-- req:document-sections-0007 -->
  paper, orientation, margins, gutter, columns, line numbers,
  vertical alignment, header/footer distances, the full
  `HeaderFooterConfig` (primary/first-page/even-page variants,
  different-first-page, different-odd/even, link-to-previous, page
  numbering restart/format), footnote/endnote placement.
- Deleting a break merges the two sections and the preceding text <!-- req:document-sections-0008 -->
  takes the following section's formatting (Word semantics).
- Link to Previous: a section whose header/footer config links <!-- req:document-sections-0009 -->
  inherits the previous section's effective config; unlinking copies
  the inherited config in, so edits diverge from that point.
- Page numbering resolves per section: restart (`startAt`) or <!-- req:document-sections-0010 -->
  continue, each section with its own format; even/odd starts insert
  a filler page when parity requires it.
- Continuous sections balance columns at the break: <!-- req:document-sections-0011 -->
  `balanceColumns(blocks, columnCount)` partitions a block run into
  contiguous columns minimising the tallest column (earlier columns
  fuller on ties), honouring manual `columnBreakBefore` breaks
  (extra columns when breaks outnumber the section count) and
  `keepWithNext`; `planSectionColumns(doc, setup, blockHeights,
  columnCapacity?)` applies it per section — balancing only where a
  continuous break or the document end closes a multi-column
  section, other sections filling columns in order to capacity.
- Master documents: subdocument entries <!-- req:document-sections-0012 -->
  `{ id, path, title, expanded, locked }` with insert / expand /
  collapse / lock / merge / split / remove and path relinking,
  modelled in the engine and procedures.
- docx `sectPr` XML is generated and parsed back (round-trip): <!-- req:document-sections-0013 -->
  type, page size/orientation, margins, columns, header/footer
  references and distances, title-page flag, page-number format and
  start, line-number restart.
- Typst export clauses per section: `#page(...)` setup plus the <!-- req:document-sections-0014 -->
  section-start page break (`next-page`/`even-page`/`odd-page`;
  continuous emits no break, only the column change).

## Engine (`packages/client/src/lib/document/sections.ts`) <!-- req:document-sections-0015 -->

Pure, junk-tolerant: `normalizeSectionProperties`, <!-- req:document-sections-0016 -->
`collectSections(doc, baseSetup)` (index, start type, block range,
effective setup, effective header/footer after link resolution),
`insertSectionBreak(doc, atBlock, startType, properties)`,
`deleteSectionBreak(doc, breakIndex)` (Word merge semantics),
`setSectionStartType`, `setLinkToPrevious` (unlink copies),
`resolvePageNumbering(sections, pagesPerSection)`,
`balanceColumns` / `planSectionColumns`, `sectionTypstClause`,
`sectPrXml` / `parseSectPrXml`,
subdocument ops, `SECTION_CATALOGUE`.

## Panel <!-- req:document-sections-0017 -->

Layout → Breaks gains the four section-break insert buttons and a <!-- req:document-sections-0018 -->
section list (start type per break, delete, link-to-previous toggle,
page-number restart/format summary). The break renders in the editor
as a labelled divider. Header/footer editing stays in the existing
Header & Footer bar, now per effective section config.

## Procedures (`document.sections.*`, auto-MCP) <!-- req:document-sections-0019 -->

`catalogue`, `collect`, `apply` (insert/delete/start-type/link ops <!-- req:document-sections-0020 -->
over a supplied document), `numbering`, `balanceColumns`
(per-section column plan from measured block heights), `sectPr`
(generate/parse),
`subdocuments` (master-document ops). Pure computation, same
permissions as the rest of `document.*`.

## Honest partials <!-- req:document-sections-0021 -->

Header/footer zones carry text + field tokens (tables/pictures/ <!-- req:document-sections-0022 -->
shapes in headers remain open); double-click-to-edit header/footer
and show-document-text toggle remain open; subdocuments are modelled
and operable via procedures, in-editor placeholder rendering remains
open; continuous column balancing is computed by the engine and
procedure from measured block heights, live editor reflow from those
measurements remains open.
