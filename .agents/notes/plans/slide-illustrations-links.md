# Plan + contract: Slide §3.2 Illustrations + §3.3 Links (slice 12)

Status: built (2026-12-27), merge-pending stacked on slice 11.
Parity 120 checked / 476 open. No new dependencies, no profile special cases.

## Scope

- Shapes gallery: already §2.5 (55 preset geometries, 8 categories);
  this slice surfaces it from Illustrations with search.
- Icons: categorised built-in SVG icon library (search with
  diacritics folding), inserted as a first-class `icon` shape
  (recolourable, not a baked picture), PPTX export as SVG image,
  import recognises Dockflow icon names back to icon shapes.
- SmartArt: gallery by category (list, process, cycle, hierarchy,
  relationship, matrix, pyramid, picture), inserted as a `smartart`
  shape with editable items; layout engine computes node rects per
  category; PPTX export as grouped preset shapes + text (PowerPoint
  SmartArt graphic frames are not written — stated partial).
- Charts: gallery of chart types (column, bar, line, area, pie,
  doughnut, scatter, radar, waterfall, funnel, histogram, treemap,
  sunburst, stock, surface, map, box & whisker, combo) with honest
  render/export status per type; canvas rendering for the core set,
  data editor grid (categories × series, add/remove rows/columns)
  as the embedded-sheet surface; PPTX via pptxgenjs native types
  where they exist, nearest-type mapping stated otherwise.
- Links: hyperlink kinds web / email / slide in this deck (picker,
  incl. custom shows) / file / create new document / bookmark;
  ScreenTip text; edit/remove; Ctrl+click follow in editor, click
  follow in present mode; action settings mouse click / mouse over
  → hyperlink / run program / run macro / play sound / OLE action
  (run/macro/OLE are recorded and reported, never executed —
  security); Zoom links (slide / section / summary) as link shapes
  that jump in present mode and return; named slide bookmarks.
- 3D Models stays §17 (status only here).

## Model

All additions defaulted (old decks parse unchanged): shape kinds
`icon`, `smartart`; `iconId`, `iconColor`; `smartArt {layout,
items[]}`; chart type enum widened; link fields `linkKind`,
`linkTarget`, `screenTip`, `actionOn`, `actionKind`, `actionTarget`;
slide `bookmark`, `section`; deck `customShows[] {name, slideIds}`.

## Engine / server / panel

Pure engine `src/lib/slide-illustrations.ts` (icon catalogue +
search, SmartArt layouts + node geometry, chart catalogue + data
maths, link normalisation/validation/resolution, zoom targets).
Server procedures (auto-MCP): `presentations.illustrationsCatalogue`,
`insertIllustration`, `chartData`, `linkResolve`. Panel:
Illustrations & Links inspector section. EN/CS/SK strings.

## Verification

Unit tests for engine; slide-smoke checks (icon/smartart/chart/link
PPTX round-trips); Biome on touched files; bun-build section +
server. Full tsc/headless under parallel load is integration debt.
