# Plan + contract: PCB board graphics, outline and dimensions (slice 25)

Status: slice 25, §5 "Board graphics and outline" (10 boxes).

## Contract

- Model: `BoardGraphic` gains kinds `arc | textbox | dimension | barcode |
  image | table` beside `line | rect | circle | text | polygon`, with
  optional fields `mid` (arc), `angle`, `strokeType`, `fontSize`,
  `thickness`, `bold`, `italic`, `justify`, `mirrored`, and payloads
  `dimension`, `barcode`, `image`, `table`. `Board.origins`
  (`{ board, drill }`, mm) round-trips through `(setup (aux_axis_origin …)
  (grid_origin …))`.
- File format: `gr_arc` (start/mid/end), `gr_text_box`, `gr_text` effects
  (font size/thickness/bold/italic, justify, mirror, angle), `dimension`
  (type, layer, pts, height, format units/precision, style), `image`
  (at/scale/layer/data), `table` (column_count, cells) parse and serialise
  in `packages/client/src/lib/kicad/board.ts`; unknown heads stay preserved verbatim.
  Barcodes serialise as the filled `gr_poly` module rectangles they are
  manufactured from, plus a `gr_text` caption, so any KiCad version plots
  them exactly; the editable payload stays in the board document.
- Engine `packages/client/src/lib/kicad/board-graphics.ts` (pure, junk-tolerant):
  graphic normalisation/creation for every kind on any layer; outline
  analysis (closed-loop detection over Edge.Cuts lines/arcs/circles/
  polygons/rects, area, perimeter, open-end report); outline sources
  (DXF text via the existing importer, footprint courtyard, graphic
  conversion); dimension value/geometry for aligned, orthogonal, leader,
  radial and angular with units (mm/mil/inch), precision, prefix/suffix
  and text position; Code 39 + EAN-13 module encoding and module-run
  rectangle expansion (QR matrix supplied by the server `qrcode`
  dependency, already in the stack); stackup + drill table builders from
  board/setup; origin marker geometry.
- Server `kicad.graphics.*` (auto-MCP): catalogue, create, outline
  analysis, outlineFromDxf/outlineFromFootprint/convertToOutline, dimension, barcode (QR matrix
  generated server-side), table, origins. Inputs zod-bounded; board input
  schema extended for the new graphic kinds/payloads.
- Panel: Graphics sidebar section in the PCB editor (add shape/text/
  textbox/dimension/barcode/table/image on a chosen layer, outline
  readout + conversions, origin editors); canvas renders arcs, textboxes,
  dimensions (extension lines, arrows, value), barcode modules, images,
  tables and origin markers. No new dependencies, no profile special
  cases.

## Honest partials

- Barcode formats: QR, Code 39, EAN-13. Code 128 / DataMatrix remain.
- Reference images render as placement guides with opacity; they are not
  plotted to manufacturing outputs.
- Dimension text follows the dimension; free text dragging remains.
