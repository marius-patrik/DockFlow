# KiCad schematic graphics, page setup and plot (slice 32)

Status: landed slice 32 (371 checked / 160 open).

Contract for §2 "Graphics and text" + "Schematic outputs" in
`.agents/notes/parity/kicad.md`. Stacks on slice 31 (board synchronisation).

## Model (`src/lib/kicad/schematic.ts`)

`Schematic.graphics: SchematicGraphic[]` — one discriminated union, KiCad
node heads preserved on round-trip:

- `text` — `(text "..." (at x y angle) (effects (font (size w h) bold italic
  (color r g b a)) (justify …)) (uuid …))`, optional `href`.
- `text_box` — `(text_box "..." (at …) (size w h) (margins …) (stroke …)
  (fill …) (effects …) (uuid …))`.
- `polyline | rectangle | circle | arc | bezier` — KiCad graphic shape
  nodes with `(pts …)` / `(start …) (end …)` / `(center …) (radius …)` /
  `(start …) (mid …) (end …)`, `(stroke (width …) (type …) (color …))`,
  `(fill (type none|outline|background|color) (color …))`.
- `image` — `(image (at x y) (scale s) (uuid …) (data "base64…"))` with
  pixel size + transparency carried in the model.
- `table` — `(table (column_count n) (border …) (separators …)
  (column_widths …) (row_heights …) (cells (table_cell "…" (at …)
  (size …) (margins …) (span …) (effects …)) …) (uuid …))`.

`Schematic.pageSetup: PageSetup` — `{ paper, portrait, marginsMm,
titleBlock { title, date, revision, company, comments[] } }`, serialised
as `(paper "A4" portrait)` + `(title_block …)`. `Schematic.paper` stays
as the synced shorthand existing code reads. Junk input is normalised
(clamped margins/sizes, unknown paper → A4, colours → #rrggbb).

Hyperlinks: `href` on text/text_box/table cells plus `~{url}` / bare
http(s) URLs extracted from text by the engine; the panel opens them in
the Dockflow Browser panel.

## Engine (`src/lib/kicad/schematic-graphics.ts`)

Pure functions: graphic add/update/delete/move, table cell edit + row/
column resize, hyperlink extraction, page-setup resolution (paper
dimensions A4–A0 + US sizes, orientation, printable area), drawing-sheet
frame geometry (border, zone references, title-block cells), and plot
renderers over a draw-item list: SVG, PDF (shared `pdfFromDrawItems`),
DXF, HPGL, PostScript — colour or black-and-white, per-sheet or all
sheets (root + subsheets), frame/title block included, print scale.

## Server (`src/server/kicad-schematic-graphics.ts`)

`kicad.schematicGraphics.*` (auto-MCP): `list`, `op` (add/update/delete/
move/table-cell), `pageSetup` (resolve + frame geometry), `plot`
(format, colour, scope, scale → files), `hyperlinks`. Shared schematic
zod input carries `graphics` + `pageSetup` so panel saves keep them.

## Panel (`SchematicGraphicsSection`)

Sidebar section: add text/text box/shape/image/table, graphic list with
edit (text, position, size, font size, colour, justify, href) + delete,
page setup (paper, orientation, margins, title-block fields), plot
download (format/colour/scope/scale), hyperlink list opening in the
Browser panel. Canvas overlay rendering of graphics is a follow-up;
the section states positions numerically.

## Verification

Unit tests (round-trip each node kind, ops, table, hyperlinks, page
setup, frame geometry, plot formats colour/BW/all-sheets), kicad smoke
slice-32 checks + MCP projection, Biome, bun-build.
