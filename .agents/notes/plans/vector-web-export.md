# Vector web & export assets (parity §22)

Slice 9 landed Export for Screens, Asset Export, slices from
selection/guides, Save for Web palettes/compare, icon presets, batch
zip + history, copy/paste SVG, animated SVG, image maps.

Slice 36 completes §22:

- **Slice tool**: canvas tool (Shift+K) — drag any direction, Shift
  square, Alt from centre, pixel-snapped edges, click is a no-op;
  slices render as a dashed overlay with names. Per-slice options
  editor in Export panel: name, URL, target, alt text, background,
  type (image/no-image/HTML text), geometry, delete.
  Engine: `sliceFromDrag`/`addSliceFromDrag`/`updateSliceOptions`
  (`src/lib/illustrator/web-export.ts`); server `makeSlices`
  `source:'drag'`, `updateSlice` geometry patch.
- **Colour-table editing**: Save for Web returns colour-table rows;
  panel edits swatches (colour picker), locks entries, resets;
  edits/locks persist in localStorage and apply next run. Server
  refuses locked/invalid/unknown edits and reports applied/ignored
  (`applyColourTableEdits`).
- **PDF hyperlinks**: `hyperlinkTargets` is the single source for
  SVG `<a>`, image maps and PDF `/Link` annotations
  (`src/lib/illustrator/pdf-links.ts`, board-clipped, alt text as
  `/Contents`), wired into `renderPdf` and web PDF export.
- **Batch progress**: `batchExportStart`/`batchExportStatus` server
  job (in-memory registry, 10-minute TTL, 32-job cap, cancel flag);
  progress via the shared pure reducer `advanceBatchProgress`
  (archiving reserves the last 5%). Panel polls, shows progress bar,
  completed/total, current file (persisted toggle), cancel.

Verification: `tests/unit/illustrator-web-slice36.test.ts` (engine,
PDF annotations round-trip through pdf-lib, progress reducer) +
slice-36 checks in `scripts/illustrator-smoke.ts`. Not live-verified.
