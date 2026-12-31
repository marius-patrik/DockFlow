# Sheet requirements — Page Layout > Page Setup & Scale to Fit <!-- req:sheet-page-setup-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:sheet-page-setup-0002 -->
parity state and open clauses live in [sheet.md](sheet.md)
(Page Layout > Page Setup + Scale to Fit). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Scope <!-- req:sheet-page-setup-0003 -->

- Margins: normal/wide/narrow presets + custom margins in inches <!-- req:sheet-page-setup-0004 -->
  (left/right/top/bottom/header/footer, validated non-negative,
  header/footer inside top/bottom like Excel).
- Orientation portrait/landscape; paper size catalogue (Letter, <!-- req:sheet-page-setup-0005 -->
  Legal, Tabloid, Executive, Statement, A3/A4/A5, B4/B5, envelopes)
  with Excel paper-size codes.
- Print area: set from one or more A1 ranges (each prints on its own <!-- req:sheet-page-setup-0006 -->
  page), add range, clear. Stored as ranges; xlsx via ExcelJS
  `printArea` (comma-joined) and read back.
- Print titles: repeat rows (`1:2`) and/or repeat columns (`A:B`), <!-- req:sheet-page-setup-0007 -->
  set/clear independently; xlsx `printTitlesRow/Column`.
- Page breaks: insert/remove manual row and column breaks, reset <!-- req:sheet-page-setup-0008 -->
  all. Row breaks reuse the slice-14 outline `rowBreaks` store so
  subtotal breaks and page-setup breaks are one list; column breaks
  live on the page setup. xlsx row+col breaks round-trip (col breaks
  read from sheet XML like row breaks).
- Headings/gridlines print toggles (`showRowColHeaders`, <!-- req:sheet-page-setup-0009 -->
  `showGridLines` print flags) plus view toggles (gridlines/headings
  in the grid) stored on the setup; Univer grid honouring the view
  toggles stays open (grid surface).
- Page Setup dialog surface: sidebar section with Page / Margins / <!-- req:sheet-page-setup-0010 -->
  Header & Footer / Sheet groups (the dialog's four tabs as groups).
- Scaling: adjust to % (10–400) or fit to N pages wide × tall <!-- req:sheet-page-setup-0011 -->
  (0 = as many as needed), fit/scale mode switch; Scale-to-Fit
  width/height/scale controls are the same fields.
- Page order down-then-over / over-then-down; first page number <!-- req:sheet-page-setup-0012 -->
  (blank = automatic).
- Header/footer content: odd/even/first header+footer strings in <!-- req:sheet-page-setup-0013 -->
  Excel code form (`&P` page, `&N` pages, `&D` date, `&T` time,
  `&F` file, `&A` sheet, `&Z` path, `&G` picture, `&L/&C/&R`
  sections, `&&` literal), different-first / different-odd-even
  toggles, scale-with-document and align-with-margins flags, and a
  server renderer expanding codes for a given page context (picture
  and font codes are preserved in storage; the renderer reports the
  picture placeholder and strips font codes — annotated partial).
- Sheet properties: print gridlines/headings, black & white, draft <!-- req:sheet-page-setup-0014 -->
  quality, comments printing (none/as displayed/at end), cell
  errors display (displayed/blank/--/#N/A), centre horizontally /
  vertically.
- Copy page setup to other sheets (one, several, or all sheets; <!-- req:sheet-page-setup-0015 -->
  print area/titles/breaks copy with it, Excel group behaviour).
- Background picture (Page Layout > Background / Delete Background): <!-- req:sheet-page-setup-0016 -->
  PNG/JPEG/GIF/BMP, validated by magic bytes against the declared
  media type, 8 MiB decoded cap, stored base64 on the setup; screen
  only (never printed), tiled preview + choose/delete in the sidebar
  section, copies with copy-page-setup. xlsx round-trip as worksheet
  `<picture r:id>` + `xl/media` part (deduped across sheets) +
  image relationship; import resolves the same parts and skips
  unsupported/oversize pictures. Univer grid tiling stays open.

## Contract <!-- req:sheet-page-setup-0017 -->

Model (`packages/client/src/lib/sheet-model.ts`): each worksheet gains `pageSetup` <!-- req:sheet-page-setup-0018 -->
(defaulted via `blankPageSetup()`, old saves valid).

<!-- req:sheet-page-setup-0019 -->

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
  backgroundPicture?: { name; mediaType; dataBase64 }; // screen only
}
```

Pure engine `packages/client/src/lib/sheet-page-setup.ts` over `SheetWorkbook` <!-- req:sheet-page-setup-0020 -->
(server-side processing rule), procedures in
`packages/server/src/sheet-page-setup-procedures.ts` spread into the sheet
router (auto-project as MCP tools), sidebar section
`packages/client/src/components/sheet/sheet-page-setup-section.tsx`, EN/CS/SK keys
under `sheet.pageSetup.*`. The panel preserves `pageSetup` per sheet
across Univer snapshots like tables/outline/hyperlinks.

<!-- req:sheet-page-setup-0021 -->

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
setBackgroundPicture(workbook, { sheetName?, picture }) // null clears
```

xlsx round-trip via ExcelJS: `ws.pageSetup` (orientation, paperSize <!-- req:sheet-page-setup-0022 -->
code, fit/scale, pageOrder, margins, blackAndWhite, draft,
cellComments, errors, showGridLines/showRowColHeaders print flags,
firstPageNumber, centring, printArea, printTitlesRow/Column),
`ws.headerFooter`, column breaks via `ws.getColumn(n).addPageBreak()`
/ sheet-XML `<colBreaks>` on import, view toggles via `ws.views`.
Print-area/titles defined names ExcelJS writes are consumed back
into the model, not left as user defined names.
