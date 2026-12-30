# Document requirements — Insert > Pages

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in [document.md](document.md)
(§3 Pages). No profile special cases.

## Model

- Pure engine `packages/client/src/lib/document/insert-pages.ts` (no tiptap imports,
  shared by editor, server Typst serializer/parser and tests):
  - `COVER_TEMPLATES`: six cover designs (classic, modern, minimal,
    report, proposal, academic) as data — accent colour, alignment,
    title size, rule placement, field order/spacing. Adding a design
    is a data entry, never a component.
  - `CoverProperties` = `{ title, subtitle, author, date, company }`,
    the Word building-block document properties a cover carries.
    `normalizeCoverProperties(input, fallbackDate)` is the trust
    boundary: strings trimmed/capped, junk dropped, empty title/date
    fall back to placeholders so a cover never renders blank fields.
  - `buildCoverPage(templateId, properties)` → Tiptap JSON blocks.
    Every block carries `coverField` (`title|subtitle|author|date|
    company|rule|spacer`) + `coverTemplate` attrs on paragraph/heading
    (registered in the paragraph-format global attributes, rendered as
    data attrs), so the cover stays fully editable text — no locked
    building-block region — while remaining machine-identifiable.
    The last cover block is followed by an empty paragraph with
    `pageBreakBefore`, so body text starts on page 2.
  - `coverPageRange(blocks)` finds the leading cover block run;
    `removeCoverPage(blocks)` drops it (and the page-break spacer
    paragraph it owned) leaving body blocks untouched;
    `coverPropertiesFromBlocks(blocks)` reads the current field
    values back for the gallery form; `applyCoverProperties(blocks,
    properties)` rewrites field text in place (template/attrs kept).
  - `blankPageBlocks()` → one empty paragraph with `pageBreakBefore`
    (the blank page) — inserted at the cursor, following content
    keeps its own break behaviour.
- Page break (Ctrl+Enter / Insert > Page break): splits the current
  text block at the cursor and sets `pageBreakBefore` on the new
  block — the same representation the Paragraph submenu toggle and
  the Typst serializer already use, so all three paths agree.

## Typst round-trip

- Serializer emits a `// dockflow-cover: {template, field}` marker
  comment before each cover block (same pattern as
  `// dockflow-styles:`), then the block normally (accent rule =
  coloured `#line`, spacers = `#v(...)`). Parser consumes the marker
  and restores `coverField`/`coverTemplate` attrs on the next block,
  so cover identity, properties and removal survive a source-mode
  switch and PDF export renders the cover.
- Blank page / page break already round-trip via `#pagebreak()`.

## Server

- `document.insert.coverTemplates` (query) and
  `document.insert.coverPage` (mutation: template id + properties →
  blocks) — protected, zod-bounded, auto-projected as MCP tools, so
  agents build covers with the identical engine.

## UI

- Insert submenu in the global toolbar (next to Link/Image/Table):
  Cover page… (opens the transient Insert bar, find/editing-bar
  pattern, no in-panel toolbar), Blank page, Page break (Ctrl+Enter),
  Remove cover page (disabled state stated when no cover present).
- Insert bar: template gallery (accent/alignment preview swatches),
  title/subtitle/author/date/company fields prefilled from the
  current cover when one exists, Insert cover (replaces an existing
  cover, Word behaviour) / Update fields, Remove cover, Blank page
  and Page break buttons. EN/CS/SK strings.
- Ctrl+Enter in the editor inserts a page break at the cursor.
