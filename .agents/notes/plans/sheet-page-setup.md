# Sheet slice 16 — Page Layout > Page Setup & Scale to Fit

Status: implemented 2026-12-28. Parity 144 → 161 checked / 693 open (17 boxes; background picture and Arrange objects stay open). Base: slice 15 tip (144 checked / 710
open, Insert Links & Symbols, unmerged — this slice stacks on it).
Parity: `.agents/notes/requirements/sheet.md` Page Layout > Page Setup (15 open
boxes) and Scale to Fit / Sheet Options (4 open boxes). No new
dependencies, no profile special cases.

Section choice: Illustrations, Charts, Sparklines, Slicers, Text
boxes and Draw ahead of Page Layout all need a drawing-object model
on the worksheet (anchored objects Univer's snapshot subset does not
carry yet, noted in slice 15); Themes need a workbook theme model
that recolours cells/tables/charts consistently. Page Setup is
per-sheet state that round-trips through xlsx today (ExcelJS
`pageSetup`, `headerFooter`, print area/titles defined names, row/col
breaks) and unblocks the Printing section later. Background picture
(drawing object) and Arrange objects stay open, noted here.

## Scope

- Margins: normal/wide/narrow presets + custom margins in inches
  (left/right/top/bottom/header/footer, validated non-negative,
  header/footer inside top/bottom like Excel).
- Orientation portrait/landscape; paper size catalogue (Letter,
  Legal, Tabloid, Executive, Statement, A3/A4/A5, B4/B5, envelopes)
  with Excel paper-size codes.
- Print area: set from one or more A1 ranges (each prints on its own
  page), add range, clear. Stored as ranges; xlsx via ExcelJS
  `printArea` (comma-joined) and read back.
- Print titles: repeat rows (`1:2`) and/or repeat columns (`A:B`),
  set/clear independently; xlsx `printTitlesRow/Column`.
- Page breaks: insert/remove manual row and column breaks, reset
  all. Row breaks reuse the slice-14 outline `rowBreaks` store so
  subtotal breaks and page-setup breaks are one list; column breaks
  live on the page setup. xlsx row+col breaks round-trip (col breaks
  read from sheet XML like row breaks).
- Headings/gridlines print toggles (`showRowColHeaders`,
  `showGridLines` print flags) plus view toggles (gridlines/headings
  in the grid) stored on the setup; Univer grid honouring the view
  toggles stays open (grid surface).
- Page Setup dialog surface: sidebar section with Page / Margins /
  Header & Footer / Sheet groups (the dialog's four tabs as groups).
- Scaling: adjust to % (10–400) or fit to N pages wide × tall
  (0 = as many as needed), fit/scale mode switch; Scale-to-Fit
  width/height/scale controls are the same fields.
- Page order down-then-over / over-then-down; first page number
  (blank = automatic).
- Header/footer content: odd/even/first header+footer strings in
  Excel code form (`&P` page, `&N` pages, `&D` date, `&T` time,
  `&F` file, `&A` sheet, `&Z` path, `&G` picture, `&L/&C/&R`
  sections, `&&` literal), different-first / different-odd-even
  toggles, scale-with-document and align-with-margins flags, and a
  server renderer expanding codes for a given page context (picture
  and font codes are preserved in storage; the renderer reports the
  picture placeholder and strips font codes — annotated partial).
- Sheet properties: print gridlines/headings, black & white, draft
  quality, comments printing (none/as displayed/at end), cell
  errors display (displayed/blank/--/#N/A), centre horizontally /
  vertically.
- Copy page setup to other sheets (one, several, or all sheets;
  print area/titles/breaks copy with it, Excel group behaviour).

## Contract

Model (`packages/client/src/lib/sheet-model.ts`): each worksheet gains `pageSetup`
(defaulted via `blankPageSetup()`, old saves valid).

```ts
interface SheetPageSetup {
  orientation: 'portrait' | 'landscape';
  paperSize: SheetPaperSize; // 'letter' | 'a4' | ...
  margins: { left; right; top; bottom; header; footer }; // inches
  fitToPage: boolean;
  scale: number;        // percent, used when fitToPage is false
  fitToWidth: number;   // 0 = as many as needed
  fitToHeight: number;
  pageOrder: 'downThenOver' | 'overThenDown';
  firstPageNumber?: number;
  printArea: SheetRange[];              // empty = whole sheet
  printTitles: { rows?: {start;end}; columns?: {start;end} };
  columnBreaks: number[];               // break before this column
  headerFooter: { oddHeader; oddFooter; evenHeader; evenFooter;
    firstHeader; firstFooter; differentFirst; differentOddEven;
    scaleWithDoc; alignWithMargins };
  printGridlines: boolean; printHeadings: boolean;
  blackAndWhite: boolean; draft: boolean;
  comments: 'none' | 'asDisplayed' | 'atEnd';
  errors: 'displayed' | 'blank' | 'dash' | 'na';
  horizontalCentered: boolean; verticalCentered: boolean;
  showGridLines: boolean; showHeadings: boolean; // view toggles
}
```

Pure engine `packages/client/src/lib/sheet-page-setup.ts` over `SheetWorkbook`
(server-side processing rule), procedures in
`packages/server/src/sheet-page-setup-procedures.ts` spread into the sheet
router (auto-project as MCP tools), sidebar section
`packages/client/src/components/sheet/sheet-page-setup-section.tsx`, EN/CS/SK keys
under `sheet.pageSetup.*`. The panel preserves `pageSetup` per sheet
across Univer snapshots like tables/outline/hyperlinks.

```ts
pageSetupInfo(workbook, { sheetName? }): { sheet, setup, rowBreaks, summary }
setPageSetup(workbook, { sheetName?, patch }): { workbook, setup }
applyMarginPreset(workbook, { sheetName?, preset })
setPrintArea(workbook, { sheetName?, ranges?: string[] }) // []/omit clears
setPrintTitles(workbook, { sheetName?, rows?: string|null, columns?: string|null })
setPageBreak(workbook, { sheetName?, axis, index, present })
resetPageBreaks(workbook, { sheetName? })
setHeaderFooter(workbook, { sheetName?, patch })
renderHeaderFooter(workbook, { sheetName?, page, pages, date?, ... })
copyPageSetup(workbook, { fromSheetName?, toSheetNames? }) // omit = all others
```

xlsx round-trip via ExcelJS: `ws.pageSetup` (orientation, paperSize
code, fit/scale, pageOrder, margins, blackAndWhite, draft,
cellComments, errors, showGridLines/showRowColHeaders print flags,
firstPageNumber, centring, printArea, printTitlesRow/Column),
`ws.headerFooter`, column breaks via `ws.getColumn(n).addPageBreak()`
/ sheet-XML `<colBreaks>` on import, view toggles via `ws.views`.
Print-area/titles defined names ExcelJS writes are consumed back
into the model, not left as user defined names.
