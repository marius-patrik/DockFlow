# Sheet requirements — Insert > Charts core <!-- req:sheet-charts-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:sheet-charts-0002 -->
parity state and open clauses live in [sheet.md](sheet.md)
(Insert > Charts). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Scope <!-- req:sheet-charts-0003 -->

- Chart object on the worksheet model (`charts`, default `[]`): <!-- req:sheet-charts-0004 -->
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
- Create from a range with Excel-style inference (first row = series <!-- req:sheet-charts-0005 -->
  names, first column = categories when text), series in
  columns/rows, switch row/column re-derives from the source range.
- Recommended Charts heuristics from range shape. <!-- req:sheet-charts-0006 -->
- Add/remove/edit series, update chart settings, move/resize anchor, <!-- req:sheet-charts-0007 -->
  delete chart.
- Server-side chart computation (`chartData`): resolved title/names, <!-- req:sheet-charts-0008 -->
  categories, values (blanks/errors per empty-cell rule, hidden rows
  excluded unless shown), stacked/percent totals, pie percentages,
  nice axis ticks (incl. log), theme-accent colours (vary by point
  for pie/doughnut), trendline points + equation/R² (linear,
  exponential, logarithmic, power, polynomial-2, moving average,
  forecast), error-bar magnitudes (fixed/percentage/SD/SE).
- Sidebar Charts section: range + type + recommended, chart list, <!-- req:sheet-charts-0009 -->
  SVG preview rendered from server-computed data, adjustable
  title/legend/labels/gap/overlap/hole/palette/empty/hidden/
  gridlines/anchor size, series add/remove, switch row/column,
  delete. EN/CS/SK `sheet.charts.*`.

Open in the parity checklist ([sheet.md](sheet.md)): 3-D variants, pie-of-pie/ <!-- req:sheet-charts-0010 -->
bar-of-pie, bubble/stock/surface/radar/treemap/sunburst/histogram/
box/waterfall/funnel/map/combo/PivotChart, chart-sheet move, .crtx
templates, xlsx chart round-trip (ExcelJS has no chart writer),
grid-anchored rendering in Univer (sidebar preview is the surface),
per-point formatting, chart filters UI, animation, copy-as-image.
