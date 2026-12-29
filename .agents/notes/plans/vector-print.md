# Vector print & prepress depth (parity §21, slice 35)

Status: built slice 35 (477 checked / 237 open). No new dependencies, no
profile special cases, no document-model migration (new print fields are
optional with back-compatible defaults).

## Problem

Slice 7 landed the print plan, separations, preflight and package basics,
but §21 still had 13 open boxes: placement/tiling detail was plan-only and
unexposed in the panel, overprint/flattener/convert-spot fields were stored
without being honoured, preflight ignored placed-image links, print presets
did not exist, the package report claimed the model had no linked images,
and there was no flattener preview or Attributes section.

## Contract

- `PrintSettings` (`packages/client/src/lib/illustrator/prepress.ts`) gains optional fields:
  `placement` (9-point), `placementOffsetX/Y`, `tileMode`
  (`imageable|full`), `imageableMargin`, `overprintBlack`, `screening`
  (`mode host|in-rip`, `resolutionDpi`, `frequencyLpi`, `angleOffset`,
  `spotFunction`), `emulsion` (`up|down`), `polarity`
  (`positive|negative`), `printerResolutionDpi`. `planPrintPages` returns a
  per-page `placement` origin inside the media and tiles against the
  imageable area or the full page; the PDF renderer places pages at exactly
  that origin, so plan and output match by construction.
- Engine `packages/client/src/lib/illustrator/print-system.ts`, pure:
  - `MEDIA_PRESETS` (A5/A4/A3/Letter/Legal/Tabloid, points) and
    `normalizePrintSettings(input)` — junk-tolerant: unknown keys dropped,
    wrong types fall back to defaults, numbers clamped.
  - `screeningTable(doc, settings)` — per-plate frequency/angle/spot
    function (process angles C15 M75 Y0 K45 + offset, spots offset from
    45°); the RIP applies the table, Dockflow reports it in the print
    notes and the separations readout.
  - `separationsReport(doc, settings)` — plates (spot plates drop and fold
    into process CMYK when `convertSpotToProcess`), screening table,
    emulsion/polarity flags with mirrored/negative readout.
  - `flattenerRegions(doc, preset)` + `flattenerDecision(doc, settings)` —
    transparency/blend/mask regions with bounds and complexity score,
    raster resolution per preset (low 72 / medium 150 / high 300 ppi),
    flatten decision and report line; PDF/X-1a and separations output bake
    alpha, composite print keeps live transparency.
  - Print presets: `PrintPreset {id, name, settings}`,
    `normalizePrintPresets`, `upsertPrintPreset`, `deletePrintPreset`,
    `exportPrintPresets` / `importPrintPresets` (JSON envelope,
    strict-normalised on import, capped).
  - `linkInventory(doc)` — placed-image links (path, status, embedded,
    effective ppi from natural size over placed size).
  - Attributes: `readAttributes(doc, nodeId)` /
    `setAttributes(doc, nodeId, patch)` — overprint per appearance item,
    knockout / knockout group, hyperlink URL (image-map area derives from
    the hyperlink in web export).
- `preflight()` adds missing/modified placed-link and low-effective-ppi
  warnings (<150 ppi warning, <72 ppi error) plus link/image summary
  counts. `packageReport()` lists real fonts and links; package zip gains
  `links/` reference entries beside `fonts/`.
- Renderer (`renderPdf`): placement origin honoured, `overprintBlack`
  gives black fills/strokes/text the overprint ExtGState (unless overprint
  is discarded), flattener decision + screening/emulsion/polarity/
  convert-spot reported in print notes, spot paints render as process
  CMYK when converted.
- Procedures (auto-MCP, `packages/server/src/illustrator-print.ts`, spread into the
  illustrator router): `printCatalogue`, `printOp`
  (normalize/plan/summary/screening/flattener/presets/attributes). Pure
  computation over supplied JSON; no host/DB access. `printDocument`
  input accepts the new settings fields.
- Panel: Prepress gains complete Print fields (media preset/size/
  orientation, placement + offsets, scaling, tile mode/overlap, output,
  screening, emulsion/polarity, resolutions, overprint/flattener/
  overprint-black, convert-spot), a Summary section, print presets
  (save/load/delete/export/import, persisted per account in localStorage
  like File/Workspace panels), Flattener Preview mini-map with region list
  and fit-zoom readout, and an Attributes section for the selection
  (`selectedId` passed from `IllustratorPanel`).
- i18n: `vectorPrint` keys EN/CS/SK for the new section headings/labels.

## Open by design

Physical printer selection (host/Tauri), PostScript graphics options
(flatness/font download/level), print colour management (ICC transform is
§27) and the main-canvas tiling overlay stay annotated open in parity §21.

## Verification

Unit tests `.dev/tests/unit/illustrator-print-system.test.ts` +
package/preflight link cases in `illustrator-formats.test.ts`,
illustrator smoke slice-35 checks, Biome + typecheck on touched files.
Not verified in the live view until confirmed in the live client.
