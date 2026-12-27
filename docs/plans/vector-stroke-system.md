# Vector slice 23 — Stroke system completion (§9)

Contract: pure engine `src/lib/illustrator/stroke-system.ts` shared by panel,
server procedures (auto-MCP) and tests. No new dependencies, no profile
special cases.

- `StrokeStyle.dashAlign: 'none' | 'corners'` (absent = none). Corners mode
  adjusts dash/gap lengths per straight run between corners/endpoints so a
  dash starts/ends at every corner and endpoint (Illustrator "Align dashes
  to corners and path ends, adjusting lengths to fit").
- `alignedDashPattern(dash, runLength)` scales the pattern by an integer
  number of repeats nearest the run; `dashRuns(points, closed, style)`
  returns visible dash polylines honouring alignment, offset (none mode),
  caps handled by outline expansion.
- `strokePreviewBounds(subpaths, style, brushWidth?)` — preview bounds
  including weight, align (inside contributes 0 outward), miter spike
  (capped by miterLimit), projecting/round caps, arrowheads, width-profile
  maximum, brush width override. Geometric bounds stay path-only.
- `outlineStrokeFull(subpaths, style)` — filled outline rings: dash runs
  expanded with cap/join geometry, arrowheads as polygons
  (triangle/circle/diamond/bar, scaled, tip at endpoint), variable-width
  profile outline, align inside/outside offset. Brush strokes expand via
  the existing brush engine (brush overrides plain stroke rendering).
- Server: `illustrator.strokeProbe` (dash runs + bounds for a style over
  polylines) and `illustrator.outlineStrokeFull` (document node ids →
  outline subpaths), auto-MCP.
- Panel: dash-align select in Appearance stroke controls; preview/geometric
  bounds readout honours the existing usePreviewBounds preference.

Boxes flipped only where verified by unit tests + smoke.
