# Slide slice 23 — §13 Shapes, Geometry, Fills & Effects

Form follows function.

## Contract

- Model (`slideShapeSchema`, all new fields defaulted so old decks parse
  unchanged): adjustment values, freeform path points (corner/smooth/
  straight + Bezier handles, open/closed), connector kind + glued
  endpoints (shape id + connection site), line compound + arrow sizes,
  fill transparency, gradient type/direction/stops, pattern fill,
  picture-fill tiling, background fill, outline type/transparency,
  detailed shadow/reflection/glow/soft-edge parameters, bevel/contour/
  depth, 3-D material/lighting/Z-rotation/perspective/distance/keep-text-
  flat, decorative + lock-aspect + original size (scale %), picture
  saturation/tone/recolour/transparent colour/artistic effect/crop
  shape+aspect/compression target, SVG path list.
- Engine `src/lib/slide-shapes.ts` (pure, shared panel/server/tests):
  preset catalogue over the slice-8 gallery (125 presets, 8 categories)
  with per-preset adjustment definitions + defaults; drag-draw geometry
  (Shift constrain square/circle/45°, Ctrl from centre, Alt snap
  override, grid snap); Change Shape keeping size/format/text; Edit
  Points (add/delete/move, smooth/straight/corner, open/close, Bezier
  sampling to SVG path); Merge Shapes (union/combine/fragment/
  intersect/subtract over simple polygons, Greiner–Hormann clipping,
  result = freeform shapes); freeform⇄shape conversion; connectors
  (straight/elbow/curved routing, 8 connection sites, glue + reroute);
  exact position/size/rotation/scale-% pane model; text-box options;
  alt text + decorative; Selection Pane ops (rename/show/hide/z-order/
  multi-select); group/ungroup/regroup/edit-inside/group-format; lock;
  eyedropper (fill/outline/text); duplicate with repeat spacing;
  Shape Styles theme matrix; solid/gradient (presets, types, stops)/
  picture-texture/pattern (OOXML catalogue)/no/background fill;
  outline variants; shadow/reflection/glow/soft-edges/bevel/3-D
  format/3-D rotation presets + parameters + CSS projection; text
  effects patch; picture corrections/colour/artistic catalogue/crop/
  compress/change/reset/styles/border; SVG path parse + per-path
  recolour + convert to shapes; icon convert to shape.
- UI: `SlideShapesSection` inspector section after Masters (no
  secondary header): catalogue search + insert/change, adjustments,
  position/size, fill/outline/effects, selection pane, group/lock/
  duplicate/eyedropper/merge/connectors, picture + SVG/icon formatting,
  alt/decorative. EN/CS/SK i18n together.
- Canvas: detailed fill/effects CSS, freeform clip, connector routing
  and adjustment-aware corner radius in `SlideShapeView`.
- Server: `presentations.shapesCatalogue` + `shapesOp` (auto-MCP).
- Honest partials stay annotated in parity: exact OOXML adjustment
  rendering per preset, canvas drag handles for points/connectors,
  merge of self-intersecting paths, artistic-effect pixel pipelines,
  PPTX round-trip of the new fields (§23).
