# Sheet slice 15 — Insert > Links & Symbols

Status: implemented 2026-12-27. Parity 134 → 144 checked / 710 open (10 boxes; auto-detect-while-typing stays open). Base: slice 14 tip (134 checked / 720
open, Data Outline & Subtotal, unmerged — this slice stacks on it).
Parity: `.agents/notes/requirements/sheet.md` Insert > Links (8 open boxes) and
Insert > Symbols (3 open boxes). No new dependencies, no profile
special cases.

Section choice: Illustrations, Charts, Sparklines and Slicers ahead
of Links in the checklist all need a drawing-object model on the
worksheet (anchored objects Univer's snapshot subset does not carry
yet); Links and Symbols are cell-level, round-trip through xlsx
today, and unblock Clear Hyperlinks / Go To Special comments-style
coverage later. The drawing-object sections stay open, noted here.

## Scope

Links:
- Insert hyperlink to existing file / web page: address, display
  text, screen tip (tooltip). Bare `www.` addresses gain `https://`;
  dangerous schemes (`javascript:`, `data:`, `vbscript:`) are
  refused at the engine boundary.
- Hyperlink to a place in this document: `Sheet!A1` (quoted sheet
  names), a bare cell ref on the same sheet, or a defined name;
  the target sheet/name must exist.
- Hyperlink to a new document: target file name stored; following
  it reports a create-document action (the panel creates a blank
  workbook under that name through the existing create flow).
- Hyperlink to an e-mail address with optional subject
  (`mailto:` target).
- Edit / remove hyperlink (range-scoped; removal keeps cell text),
  list hyperlinks workbook-wide, follow/resolve a hyperlink to a
  typed action (open URL, mail, jump to sheet+ref, open file,
  create document). Ctrl+click inside the Univer grid stays open
  (grid surface); the sidebar list is the follow entry point.
- `HYPERLINK()` function: already evaluates to friendly name / link
  text in calc; this slice surfaces formula links in the hyperlink
  list and resolve path so they navigate like inserted links.
- Auto-hyperlink detection: scan text cells (whole sheet or range)
  for URLs / e-mail addresses and turn exact-match cells into
  links, Excel-style. Typing-time detection in the grid stays open.
- Follow hyperlink to an external workbook cell: target like
  `Book.xlsx#Sheet!A1` (or `[Book.xlsx]Sheet!A1`) is stored as a
  file link with a location fragment and resolves to an
  external-workbook action naming workbook, sheet and ref.

Symbols:
- Symbol catalogue grouped by subset (currency, math, arrows,
  punctuation/legal, Greek, misc) with names and code points,
  searchable by name/subset/character/code; recently used symbols
  tracked per workbook (most recent first, capped).
- Special characters (© ® ™ § ¶ etc.) are catalogue entries.
- Emoji insertion: emoji subset in the same catalogue/picker.
- Insert symbol into a cell: append to existing text or replace,
  recording recency. Font-subset browsing beyond the catalogue
  subsets stays open.

## Contract

Model (`packages/client/src/lib/sheet-model.ts`): each worksheet gains
`hyperlinks` (defaulted, old saves valid); the workbook gains
`recentSymbols` (defaulted).

```ts
interface SheetHyperlink {
  range: SheetRange;
  kind: 'web' | 'email' | 'file' | 'place' | 'newDocument';
  /** Normalised target: URL, mailto:, path, Sheet!A1 / defined name. */
  target: string;
  display?: string;
  tooltip?: string;
  /** External-workbook fragment: Sheet!A1 inside target file. */
  location?: string;
}
```

Pure engine `packages/client/src/lib/sheet-links.ts` over `SheetWorkbook`
(server-side processing rule), procedures in
`packages/server/src/sheet-links-procedures.ts` spread into the sheet router
(auto-project as MCP tools), sidebar section
`packages/client/src/components/sheet/sheet-links-section.tsx`, EN/CS/SK keys under
`sheet.links.*`. Symbol catalogue + insert logic in
`packages/client/src/lib/sheet-symbols.ts`.

```ts
listHyperlinks(workbook, { sheetName? }): { links: ListedHyperlink[] }
setHyperlink(workbook, { sheetName?, range, kind?, target, display?, tooltip?, subject? })
removeHyperlinks(workbook, { sheetName?, range? }): { workbook, removed }
resolveHyperlink(workbook, { sheetName?, cell }): { action } | throws
detectHyperlinks(workbook, { sheetName?, range? }): { workbook, created }
searchSymbols({ query?, subset? }): { symbols: SheetSymbol[] }
insertSymbol(workbook, { sheetName?, cell, symbol, mode?: 'append'|'replace' })
```

`ListedHyperlink` adds `sheet`, `ref` (A1), `source:
'inserted'|'formula'`. Inserted links apply the Excel hyperlink
style (blue + underline) to covered cells without clobbering other
style keys; existing cell text is kept, empty cells receive the
display text (or target).

xlsx round-trip via ExcelJS: export writes
`{ text, hyperlink, tooltip }` (internal place links use
`hyperlink: '#Sheet!A1'`), import reads hyperlink values back into
the model (kind re-derived from target). New-document links export
as file links (Excel has no distinct xlsx marker) and re-import as
file links — annotated partial.
