# Vector §26 File Formats & Round-Trip Fidelity depth (slice 32)

Contract: parity §26 engine + panel + procedures. No new dependencies, no
profile special cases. Stacked on slice 31 (§25 i18n). DWG decoder and
licensed/legacy binary decoders stay decision-gated: this slice documents
their status/matrix honestly, it does not add a decoder.

## Engine `src/lib/illustrator/format-fidelity.ts`
- Format matrix: every §26 format (ai/ait/eps/svg/svgz/pdf/dxf/dwg,
  png/jpeg/tiff/psd/gif/bmp/tga/webp, emf/wmf/cgm/dcs/pict, fxg) with
  read/write status (full/partial/status-only/unsupported), fidelity
  notes and the decision gate where one applies.
- Magic-byte + extension format detection (content wins over name).
- SVG audit: counts paths/gradients/patterns/text/symbols/masks/blend
  modes/CSS and lists unsupported constructs before import.
- Round-trip structural diff: before/after documents compared per
  category (paths, appearance, colour, gradients, patterns, brushes,
  symbols, type, layers, artboards, guides, placed, masks, effects,
  variables/styles/libraries) with itemised changes + fidelity score.
- Deterministic canonical serialisation (sorted keys, stable numbers)
  + content hash, so identical documents export byte-identically.
- Import-report categorisation: fonts/effects/colours/approximations,
  severity, never-silent summary for the report dialog.
- Clipboard format catalogue (native JSON AICB-equivalent, PDF, SVG,
  PNG) with best-format choice per paste target.
- Placed-file matrix: link vs embed + edit-original per format.

## Server (auto-MCP)
`illustrator.formatFidelityCatalogue`, `illustrator.formatFidelityOp`
(matrix/detect/audit-svg/diff/canonical/report/clipboard/placed/legacy).

## Panel
FilePanel Formats section: matrix summary, SVG audit of current export,
round-trip self-check (export→import→diff), deterministic hash,
clipboard + placed matrices. EN/CS/SK keys.

## Honest partials
DWG/EMF/WMF/FXG/CGM/DCS/PICT remain status-only pending decoder
decisions; PSD layered write, BMP/TGA raster, PDF thumbnails/layers/
security/tagged and opaque unknown-construct preservation stay open.
Round-trip diff is the harness; per-category boxes flip only where a
named test proves the actual format round-trip.
