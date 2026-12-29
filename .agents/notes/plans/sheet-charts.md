# Sheet slice 18 — Insert > Charts core

Status: implemented 2026-12-28. Parity: `.agents/notes/requirements/sheet.md` Insert >
Charts (largest remaining Insert backlog). No new dependencies.

Note: origin/dev carried union-merge artefacts from the cell-styles
land batch that made `sheet-model.ts` and both `sheet-xlsx` files
unparseable; this slice repairs those fragments in place (integrating
the already-merged cell-styles fields) so sheet tests can run at all.
No cell-styles feature work (PR #64) is duplicated.

## Scope

- Chart object on the worksheet model (`charts`, default `[]`):
  type (clustered/stacked/100% column+bar, line/+markers/stacked/
  100%, area/stacked/100%, pie, doughnut, scatter/lines/smooth),
  title (literal or linked cell), axis titles, legend position,
  data labels (value/category/series/percent, position, leader
  lines), gap width, series overlap, doughnut hole size, first
  slice angle, palette (colorful/monochromatic), major gridlines,
  hidden-data and empty-cell (gap/zero/span) handling, value-axis
  bounds/unit/log/reverse, trendline + error-bar settings, anchor
  (row/column/width/height, adjustable), explicit series list
  (name literal/linked, values ref, categories ref, colour, hidden).
- Create from a range with Excel-style inference (first row = series
  names, first column = categories when text), series in
  columns/rows, switch row/column re-derives from the source range.
- Recommended Charts heuristics from range shape.
- Add/remove/edit series, update chart settings, move/resize anchor,
  delete chart.
- Server-side chart computation (`chartData`): resolved title/names,
  categories, values (blanks/errors per empty-cell rule, hidden rows
  excluded unless shown), stacked/percent totals, pie percentages,
  nice axis ticks (incl. log), theme-accent colours (vary by point
  for pie/doughnut), trendline points + equation/R² (linear,
  exponential, logarithmic, power, polynomial-2, moving average,
  forecast), error-bar magnitudes (fixed/percentage/SD/SE).
- Sidebar Charts section: range + type + recommended, chart list,
  SVG preview rendered from server-computed data, adjustable
  title/legend/labels/gap/overlap/hole/palette/empty/hidden/
  gridlines/anchor size, series add/remove, switch row/column,
  delete. EN/CS/SK `sheet.charts.*`.

Open after this slice (annotated in parity): 3-D variants, pie-of-pie/
bar-of-pie, bubble/stock/surface/radar/treemap/sunburst/histogram/
box/waterfall/funnel/map/combo/PivotChart, chart-sheet move, .crtx
templates, xlsx chart round-trip (ExcelJS has no chart writer),
grid-anchored rendering in Univer (sidebar preview is the surface),
per-point formatting, chart filters UI, animation, copy-as-image.
