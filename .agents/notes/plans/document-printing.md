# Document — Printing (§18)

Contract for the §18 Printing slice of
`.agents/notes/requirements/document.md`. Stacked on
`agent/document-parity-slice17` (§17, 327 checked / 462 open on
branch). Disjoint from the merge-pending §5 Design, §7 References,
§8 Mailings, §12 Sections, §13 Style Sets, §14 Tables, §15 Lists
stacks and from `agent/document-code-merge` (shell/panel registry;
overlap limited to whats-new/TODO/changelog appends): this slice
touches only the printing engine, a new Print bar,
`document.printing` procedures and their docs/tests. No new
dependencies, no profile special cases (layer data only).

Existing base: page setup + resolved layout (`layout.ts`
`resolveLayout`, `CONTRACT_PAPER_CM`), status-bar pagination
(`view.ts` `statusStats`), field update (`fields.ts`
`updateAllFields`), revisions/comments model (`review.ts`), hidden
text mark (`hiddenText`), server Typst compile (`compileTypst`)
behind PDF export.

## Engine — `packages/client/src/lib/document/printing.ts` (pure, server-usable)

- Printers: `PRINTERS` catalogue (system default via the browser
  print dialog, Print to PDF, Print to XPS-model) with capability
  properties (duplex, colour, paper sizes, paper sources, max
  copies, resolution); `normalizePrintSettings` clamps every field
  against the selected printer's capabilities.
- Settings: printer, copies, collate, range mode
  (all/current/custom) + custom range text, odd/even filter,
  print-what, duplex (one-sided / flip long edge / flip short
  edge), orientation + paper overrides, pages per sheet
  (1/2/4/6/8/16), scale-to-paper, markup/comments, hidden text,
  background colours/images, update fields, update linked data,
  paper source first page vs rest, booklet (fold, sheets per
  booklet).
- Page ranges: `parsePageRange(spec, pageCount, sections)` —
  `1,3,5-12`, open ranges `5-`, `-3`, section pages `p1s2`,
  section ranges `p1s2-p3s2`, whole section `s2`; invalid tokens
  and clipped pages reported as errors/warnings, duplicates
  removed, order preserved.
- Job plan: `planPrintJob(settings, docInfo)` → ordered sheets,
  each with sides (front/back) and page placements
  (`{ page, x, y, width, height, rotation }` fractions of the
  sheet): pages-per-sheet grid imposition with scale factor,
  booklet saddle-stitch imposition (blank padding to a multiple
  of 4, sheets-per-booklet splitting), collated vs uncollated
  copy ordering, duplex side pairing; summary (pages, sides,
  sheets, copies) + warnings (range clipped, booklet without
  duplex, scale-to-paper percentage via `scaleToPaperPercent`).
- Print-what: `printWhatContent(what, data)` printable text model
  for document properties, tracked-changes list, styles list,
  AutoText entries and key assignments (document itself is the
  paginated plan); `extractPrintStyles(doc)` collects paragraph/
  character styles actually used.
- Content preparation: `prepareDocForPrint(doc, settings,
  fieldContext)` — updates fields when requested (linked-data
  update reported per field), strips `hiddenText` runs unless
  print-hidden is on, reports background/markup inclusion.
- Render manifest: `printRenderManifest(plan, settings)` — the
  sheet/placement manifest the server renderer and the PDF
  export consume, so print pagination is the PDF-export
  pagination (same page setup, same resolved layout);
  `printToPdfOptions(settings)` maps settings onto PDF-export
  options (paper, orientation, range, scale).
- Preview: `previewModel(plan, zoom)` page boxes + margins ruler
  ticks for the Backstage-style preview.
- `printingCatalogue()` — printers, enums, defaults (auto-MCP
  discovery).

## Server — `document.printing` (auto-MCP)

`catalogue`, `plan` (settings + page/section info → job plan +
preview + manifest + PDF options), `parseRange`, `prepare`
(doc + settings → prepared doc + field/hidden report),
`printWhat` (what + data → printable lines). Pure computation,
bounded inputs.

## UI — Print bar (File menu)

New `DocumentPrintBar`, opened from File → Print…: printer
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

## Honest partials (boxes stay open, annotated)

- Printer enumeration/properties: catalogue + capability model;
  real OS printer discovery is not exposed to the web client —
  the system printer is reached through the browser dialog.
- Server-side print rendering: sheet/placement manifest +
  prepared document shared with PDF export pagination; binary
  imposed-PDF writing (n-up/booklet pages as PDF pages) is §22
  export work.
- Print to PDF printer parity: settings→PDF-options mapping +
  plan; tagged/bookmarked binary output stays §22.
- Manual feed/paper source and duplex are planned and reported;
  physical tray/flip control belongs to the OS driver dialog.
- Booklet via page setup: imposition planned here; folding/
  gutter page-setup integration is §6/§12 follow-up.

## Verification

`.dev/tests/unit/document-printing.test.ts`, document smoke checks,
Biome on touched files, bun build of touched entry points; full
tsc/headless noted honestly if load prevents it.
