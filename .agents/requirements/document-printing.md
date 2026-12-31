# Document requirements — Printing (§18) <!-- req:document-printing-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-printing-0002 -->
parity state and open clauses live in [document.md](document.md)
(§18 Printing). No profile special cases.

Requirements for §18 Printing of [document.md](document.md): the printing engine, the Print bar, <!-- req:document-printing-0003 -->
`document.printing` procedures and their docs/tests. No new
dependencies, no profile special cases (layer data only).

Base it builds on: page setup + resolved layout (`layout.ts` <!-- req:document-printing-0004 -->
`resolveLayout`, `CONTRACT_PAPER_CM`), status-bar pagination
(`view.ts` `statusStats`), field update (`fields.ts`
`updateAllFields`), revisions/comments model (`review.ts`), hidden
text mark (`hiddenText`), server Typst compile (`compileTypst`)
behind PDF export.

## Engine — `packages/client/src/lib/document/printing.ts` (pure, server-usable) <!-- req:document-printing-0005 -->

- Printers: `PRINTERS` catalogue (system default via the browser <!-- req:document-printing-0006 -->
  print dialog, Print to PDF, Print to XPS-model) with capability
  properties (duplex, colour, paper sizes, paper sources, max
  copies, resolution); `normalizePrintSettings` clamps every field
  against the selected printer's capabilities.
- Settings: printer, copies, collate, range mode <!-- req:document-printing-0007 -->
  (all/current/custom) + custom range text, odd/even filter,
  print-what, duplex (one-sided / flip long edge / flip short
  edge), orientation + paper overrides, pages per sheet
  (1/2/4/6/8/16), scale-to-paper, markup/comments, hidden text,
  background colours/images, update fields, update linked data,
  paper source first page vs rest, booklet (fold, sheets per
  booklet).
- Page ranges: `parsePageRange(spec, pageCount, sections)` — <!-- req:document-printing-0008 -->
  `1,3,5-12`, open ranges `5-`, `-3`, section pages `p1s2`,
  section ranges `p1s2-p3s2`, whole section `s2`; invalid tokens
  and clipped pages reported as errors/warnings, duplicates
  removed, order preserved.
- Job plan: `planPrintJob(settings, docInfo)` → ordered sheets, <!-- req:document-printing-0009 -->
  each with sides (front/back) and page placements
  (`{ page, x, y, width, height, rotation }` fractions of the
  sheet): pages-per-sheet grid imposition with scale factor,
  booklet saddle-stitch imposition (blank padding to a multiple
  of 4, sheets-per-booklet splitting), collated vs uncollated
  copy ordering, duplex side pairing; summary (pages, sides,
  sheets, copies) + warnings (range clipped, booklet without
  duplex, scale-to-paper percentage via `scaleToPaperPercent`).
- Print-what: `printWhatContent(what, data)` printable text model <!-- req:document-printing-0010 -->
  for document properties, tracked-changes list, styles list,
  AutoText entries and key assignments (document itself is the
  paginated plan); `extractPrintStyles(doc)` collects paragraph/
  character styles actually used.
- Content preparation: `prepareDocForPrint(doc, settings, <!-- req:document-printing-0011 -->
  fieldContext)` — updates fields when requested (linked-data
  update reported per field), strips `hiddenText` runs unless
  print-hidden is on, reports background/markup inclusion.
- Render manifest: `printRenderManifest(plan, settings)` — the <!-- req:document-printing-0012 -->
  sheet/placement manifest the server renderer and the PDF
  export consume, so print pagination is the PDF-export
  pagination (same page setup, same resolved layout);
  `printToPdfOptions(settings)` maps settings onto PDF-export
  options (paper, orientation, range, scale).
- Preview: `previewModel(plan, zoom)` page boxes + margins ruler <!-- req:document-printing-0013 -->
  ticks for the Backstage-style preview.
- `printingCatalogue()` — printers, enums, defaults (auto-MCP <!-- req:document-printing-0014 -->
  discovery).

## Server — `document.printing` (auto-MCP) <!-- req:document-printing-0015 -->

`catalogue`, `plan` (settings + page/section info → job plan + <!-- req:document-printing-0016 -->
preview + manifest + PDF options), `parseRange`, `prepare`
(doc + settings → prepared doc + field/hidden report),
`printWhat` (what + data → printable lines). Pure computation,
bounded inputs.

## UI — Print bar (File menu) <!-- req:document-printing-0017 -->

New `DocumentPrintBar`, opened from File → Print…: printer <!-- req:document-printing-0018 -->
picker + properties summary, copies/collate, range
(all/current/custom with live parse feedback), odd/even,
print-what picker with printable listing, duplex, orientation/
paper overrides, pages per sheet, scale to paper, markup/
hidden/background/update toggles, paper sources, booklet
options; live preview (page navigation, zoom, margins ruler,
sheet/side summary, warnings) from the engine plan; Print button
hands the prepared document to the browser print dialog
(`window.print` over a print stylesheet) and Print-to-PDF uses
the same plan. Settings persist in localStorage. Native
controls throughout (keyboard operable). EN/CS/SK.

## Honest partials (boxes stay open, annotated) <!-- req:document-printing-0019 -->

- Printer enumeration/properties: catalogue + capability model; <!-- req:document-printing-0020 -->
  real OS printer discovery is not exposed to the web client —
  the system printer is reached through the browser dialog.
- Server-side print rendering: sheet/placement manifest + <!-- req:document-printing-0021 -->
  prepared document shared with PDF export pagination; binary
  imposed-PDF writing (n-up/booklet pages as PDF pages) is §22
  export work.
- Print to PDF printer parity: settings→PDF-options mapping + <!-- req:document-printing-0022 -->
  plan; tagged/bookmarked binary output stays §22.
- Manual feed/paper source and duplex are planned and reported; <!-- req:document-printing-0023 -->
  physical tray/flip control belongs to the OS driver dialog.
- Booklet via page setup: imposition planned here; folding/ <!-- req:document-printing-0024 -->
  gutter page-setup integration is §6/§12 follow-up.

## Verification <!-- req:document-printing-0025 -->

`.dev/tests/unit/document-printing.test.ts`, document smoke checks, <!-- req:document-printing-0026 -->
Biome on touched files, bun build of touched entry points; full
tsc/headless noted honestly if load prevents it.
