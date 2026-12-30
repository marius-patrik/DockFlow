# Document requirements — Sections, Headers & Footers (§12)

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in [document.md](document.md)
(§12 Sections). No profile special cases.

Word section system for the Document panel: one shared engine
(`packages/client/src/lib/document/sections.ts`), a `sectionBreak` block atom in the
editor, Layout → Breaks controls, and `document.sections.*` tRPC
procedures (auto-projected to MCP).

## Model (Word semantics)

- A document is a sequence of sections. Each section break node
  `{ type: 'sectionBreak', attrs: { startType, properties } }` ends
  the section before it and carries that section's properties,
  exactly like Word's `sectPr` in the break paragraph. The final
  section's properties are the document `PageSetup`.
- `startType`: `next-page | continuous | even-page | odd-page` — how
  the *following* section starts. Changing it moves no content.
- `properties`: per-section overrides over the document setup —
  paper, orientation, margins, gutter, columns, line numbers,
  vertical alignment, header/footer distances, the full
  `HeaderFooterConfig` (primary/first-page/even-page variants,
  different-first-page, different-odd/even, link-to-previous, page
  numbering restart/format), footnote/endnote placement.
- Deleting a break merges the two sections and the preceding text
  takes the following section's formatting (Word semantics).
- Link to Previous: a section whose header/footer config links
  inherits the previous section's effective config; unlinking copies
  the inherited config in, so edits diverge from that point.
- Page numbering resolves per section: restart (`startAt`) or
  continue, each section with its own format; even/odd starts insert
  a filler page when parity requires it.
- Continuous sections balance columns at the break; the engine
  reports the column count change so export can emit the balance.
- Master documents: subdocument entries
  `{ id, path, title, expanded, locked }` with insert / expand /
  collapse / lock / merge / split / remove and path relinking,
  modelled in the engine and procedures.
- docx `sectPr` XML is generated and parsed back (round-trip):
  type, page size/orientation, margins, columns, header/footer
  references and distances, title-page flag, page-number format and
  start, line-number restart.
- Typst export clauses per section: `#page(...)` setup plus the
  section-start page break (`next-page`/`even-page`/`odd-page`;
  continuous emits no break, only the column change).

## Engine (`packages/client/src/lib/document/sections.ts`)

Pure, junk-tolerant: `normalizeSectionProperties`,
`collectSections(doc, baseSetup)` (index, start type, block range,
effective setup, effective header/footer after link resolution),
`insertSectionBreak(doc, atBlock, startType, properties)`,
`deleteSectionBreak(doc, breakIndex)` (Word merge semantics),
`setSectionStartType`, `setLinkToPrevious` (unlink copies),
`resolvePageNumbering(sections, pagesPerSection)`,
`sectionTypstClause`, `sectPrXml` / `parseSectPrXml`,
subdocument ops, `SECTION_CATALOGUE`.

## Panel

Layout → Breaks gains the four section-break insert buttons and a
section list (start type per break, delete, link-to-previous toggle,
page-number restart/format summary). The break renders in the editor
as a labelled divider. Header/footer editing stays in the existing
Header & Footer bar, now per effective section config.

## Procedures (`document.sections.*`, auto-MCP)

`catalogue`, `collect`, `apply` (insert/delete/start-type/link ops
over a supplied document), `numbering`, `sectPr` (generate/parse),
`subdocuments` (master-document ops). Pure computation, same
permissions as the rest of `document.*`.

## Honest partials

Header/footer zones carry text + field tokens (tables/pictures/
shapes in headers remain open); double-click-to-edit header/footer
and show-document-text toggle remain open; subdocuments are modelled
and operable via procedures, in-editor placeholder rendering remains
open; continuous column balancing is reported for export, editor
reflow remains open.
