# Sheet requirements — Insert > Links & Symbols <!-- req:sheet-links-symbols-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:sheet-links-symbols-0002 -->
parity state and open clauses live in [sheet.md](sheet.md)
(Insert > Links + Symbols). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Scope <!-- req:sheet-links-symbols-0003 -->

Links: <!-- req:sheet-links-symbols-0004 -->
- Insert hyperlink to existing file / web page: address, display <!-- req:sheet-links-symbols-0005 -->
  text, screen tip (tooltip). Bare `www.` addresses gain `https://`;
  dangerous schemes (`javascript:`, `data:`, `vbscript:`) are
  refused at the engine boundary.
- Hyperlink to a place in this document: `Sheet!A1` (quoted sheet <!-- req:sheet-links-symbols-0006 -->
  names), a bare cell ref on the same sheet, or a defined name;
  the target sheet/name must exist.
- Hyperlink to a new document: target file name stored; following <!-- req:sheet-links-symbols-0007 -->
  it reports a create-document action (the panel creates a blank
  workbook under that name through the existing create flow).
- Hyperlink to an e-mail address with optional subject <!-- req:sheet-links-symbols-0008 -->
  (`mailto:` target).
- Edit / remove hyperlink (range-scoped; removal keeps cell text), <!-- req:sheet-links-symbols-0009 -->
  list hyperlinks workbook-wide, follow/resolve a hyperlink to a
  typed action (open URL, mail, jump to sheet+ref, open file,
  create document). Ctrl+click inside the Univer grid stays open
  (grid surface); the sidebar list is the follow entry point.
- `HYPERLINK()` function: already evaluates to friendly name / link <!-- req:sheet-links-symbols-0010 -->
  text in calc; this slice surfaces formula links in the hyperlink
  list and resolve path so they navigate like inserted links.
- Auto-hyperlink detection: scan text cells (whole sheet or range) <!-- req:sheet-links-symbols-0011 -->
  for URLs / e-mail addresses and turn exact-match cells into
  links, Excel-style. Typing-time detection in the grid stays open.
- Follow hyperlink to an external workbook cell: target like <!-- req:sheet-links-symbols-0012 -->
  `Book.xlsx#Sheet!A1` (or `[Book.xlsx]Sheet!A1`) is stored as a
  file link with a location fragment and resolves to an
  external-workbook action naming workbook, sheet and ref.

Symbols: <!-- req:sheet-links-symbols-0013 -->
- Symbol catalogue grouped by subset (currency, math, arrows, <!-- req:sheet-links-symbols-0014 -->
  punctuation/legal, Greek, misc) with names and code points,
  searchable by name/subset/character/code; recently used symbols
  tracked per workbook (most recent first, capped).
- Special characters (© ® ™ § ¶ etc.) are catalogue entries. <!-- req:sheet-links-symbols-0015 -->
- Emoji insertion: emoji subset in the same catalogue/picker. <!-- req:sheet-links-symbols-0016 -->
- Insert symbol into a cell: append to existing text or replace, <!-- req:sheet-links-symbols-0017 -->
  recording recency. Font-subset browsing beyond the catalogue
  subsets stays open.

## Contract <!-- req:sheet-links-symbols-0018 -->

Model (`packages/client/src/lib/sheet-model.ts`): each worksheet gains <!-- req:sheet-links-symbols-0019 -->
`hyperlinks` (defaulted, old saves valid); the workbook gains
`recentSymbols` (defaulted).

<!-- req:sheet-links-symbols-0020 -->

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

Pure engine `packages/client/src/lib/sheet-links.ts` over `SheetWorkbook` <!-- req:sheet-links-symbols-0021 -->
(server-side processing rule), procedures in
`packages/server/src/sheet-links-procedures.ts` spread into the sheet router
(auto-project as MCP tools), sidebar section
`packages/client/src/components/sheet/sheet-links-section.tsx`, EN/CS/SK keys under
`sheet.links.*`. Symbol catalogue + insert logic in
`packages/client/src/lib/sheet-symbols.ts`.

<!-- req:sheet-links-symbols-0022 -->

```ts
listHyperlinks(workbook, { sheetName? }): { links: ListedHyperlink[] }
setHyperlink(workbook, { sheetName?, range, kind?, target, display?, tooltip?, subject? })
removeHyperlinks(workbook, { sheetName?, range? }): { workbook, removed }
resolveHyperlink(workbook, { sheetName?, cell }): { action } | throws
detectHyperlinks(workbook, { sheetName?, range? }): { workbook, created }
searchSymbols({ query?, subset? }): { symbols: SheetSymbol[] }
insertSymbol(workbook, { sheetName?, cell, symbol, mode?: 'append'|'replace' })
```

`ListedHyperlink` adds `sheet`, `ref` (A1), `source: <!-- req:sheet-links-symbols-0023 -->
'inserted'|'formula'`. Inserted links apply the Excel hyperlink
style (blue + underline) to covered cells without clobbering other
style keys; existing cell text is kept, empty cells receive the
display text (or target).

xlsx round-trip via ExcelJS: export writes <!-- req:sheet-links-symbols-0024 -->
`{ text, hyperlink, tooltip }` (internal place links use
`hyperlink: '#Sheet!A1'`), import reads hyperlink values back into
the model (kind re-derived from target). New-document links export
as file links (Excel has no distinct xlsx marker) and re-import as
file links — annotated partial.
