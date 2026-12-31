# Document requirements — Charts (Insert > Illustrations) <!-- req:document-charts-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-charts-0002 -->
parity state and open clauses live in [document.md](document.md)
(§3 Charts). No profile special cases.

## Contract <!-- req:document-charts-0003 -->

- Pure engine `packages/client/src/lib/document/chart.ts`, shared by the editor bar, <!-- req:document-charts-0004 -->
  the node view and server `document.insert.chart*` (auto-MCP, so
  agents build/edit charts through the identical model).
- Type catalogue as data: column/bar (clustered, stacked, 100%), <!-- req:document-charts-0005 -->
  line, area (stacked), pie, doughnut, scatter, bubble, radar,
  histogram, box-and-whisker, waterfall, funnel, treemap, sunburst,
  stock (OHLC), surface, tile-grid map, combo (columns + line,
  optional secondary axis). Changing type keeps categories, series
  and formatting.
- Model `DocumentChart`: `typeId`, `title`, `categories`, <!-- req:document-charts-0006 -->
  `series` (`{id, name, values, colour, hidden, kind, axis,
  smoothing, explosion}`), `hiddenCategories`, size cm,
  `colourSchemeId`, `styleId`, elements (`legend`, `dataLabels`,
  `dataTable`, `gridlines`, `trendline`, `errorBarsPercent`),
  axis titles, value-axis bounds/major unit/number format,
  `gapWidthPercent`, `overlapPercent`, `linkSource`, `altText`.
  Normalisation repairs junk (unknown type/scheme/style fall back,
  values align to categories, finite clamps, count/text caps).
- Data editor is an embedded sheet grid in the bar (categories × <!-- req:document-charts-0007 -->
  series, add/remove rows and series, rename, paste TSV/CSV);
  `parseChartDataText`/`chartDataToText` are the pure round-trip.
  Linked data: `linkSource` names a workspace CSV/TSV/JSON file;
  server `document.insert.chartRefreshLink` (host-gated, workspace
  path guard) re-reads it into categories/series; empty source is
  the embedded object.
- Elements/formatting are model data rendered by the engine: <!-- req:document-charts-0008 -->
  title, axis titles, legend position, data labels
  (value/percent/category), data table, gridlines, trendline
  (linear regression / moving average), percent error bars,
  quick layouts (element presets), colour schemes, styles,
  axis bounds/units/tick number format, series fill colour,
  gap width, overlap, pie explosion, line smoothing, and
  filter show/hide per series and category.
- Rendering: deterministic SVG (`chartSvg`) with nice axis ticks; <!-- req:document-charts-0009 -->
  statistics helpers (regression, moving average, quartiles,
  histogram bins) are pure and unit-tested.
- Editor: block atom node `documentChart` carrying the model in <!-- req:document-charts-0010 -->
  `data-document-chart` JSON; transient Chart bar (insert-bar
  pattern, no in-panel toolbar) with type gallery, data grid,
  elements, formatting, filter, link/refresh. EN/CS/SK strings.
- Typst: `// dockflow-chart: {json}` marker carries the full model <!-- req:document-charts-0011 -->
  for round-trip; the `#box` fallback lists title + data table in
  PDF.
- No new dependencies, no profile special cases. <!-- req:document-charts-0012 -->
