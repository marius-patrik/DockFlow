# Image slice 33 — Type & Shape Verification (§48)

Contract for parity §48 in `.agents/notes/parity/photoshop.md`. Follows the
slice 27–32 pattern: catalogue as data, pure engine, server probes,
panel section, auto-MCP procedures. No new dependencies, no profile
special cases. All processing server-side; the panel only renders
server results. Builds on slice 6 type/shape layers
(`src/server/image-type-shape.ts`, HarfBuzz measurement).

## Scope

- `src/lib/image-typeshape/catalogue.ts` — 12-case catalogue
  (point/paragraph type, character metrics, paragraph layout,
  hyphenation, type on a path, warp text, shape geometry, live
  shape properties, fill/stroke, path operations, frames,
  SVG/CSS copy) with diacritics-folded search + summary, honest
  status per case.
- `src/lib/image-typeshape/text-layout.ts` — pure text maths:
  - greedy wrap from measured word widths, overflow split by
    box height, point vs paragraph conversion readout;
  - tracking/leading/baseline-shift/caps (all/small/title),
    horizontal/vertical scale;
  - alignment anchors, first-line/left/right indents,
    space before/after, justify word-spacing distribution;
  - hyphenation split points (vowel-group rule) + justification
    limits (word/letter/glyph scaling clamps);
  - type on a path: arc-length placement along a polyline,
    flip side, start/end offsets, baseline shift along normal;
  - warp text displacement fields (arc/arch/bulge/flag/wave/
    fish/rise/squeeze/twist) with bend + horizontal/vertical
    distortion; bend 0 is identity.
- `src/lib/image-typeshape/shape-geometry.ts`:
  - outlines for rect, rounded rect (per-corner radii), ellipse,
    polygon (smooth indent), star (inner ratio), line with
    arrowheads (width/length/concavity);
  - polygon area/bounds/point-in-polygon, boolean path
    operations (combine/subtract/intersect/exclude) as exact
    grid coverage counts;
  - live shape resize with corner-radius linking/clamping,
    pixel snapping / align-edges;
  - stroke dash segmentation with offset, stroke align
    inside/centre/outside offsets;
  - frame fit cover/contain/fill with scale + offset + crop;
  - copy-as-SVG and copy-CSS serialisation.
- `src/server/image-typeshape-verify.ts` — server engine:
  - `typeShapeReport(doc)` — live document type/shape/frame
    layer inventory: fonts, warp styles, shape kinds, overflow;
  - `typeShapeProbe(id)` — deterministic fixture per case;
  - `verifyTypeShape()` — all probes, pass/fail evidence;
  - `typeShapePreview(doc, shape, warp)` — render a sample
    shape + warped text over the document size server-side,
    PNG preview + coverage.
- Procedures (auto-MCP): `image.typeShapeCatalogue`,
  `image.verifyTypeShape`, `image.typeShapeProbe`,
  `image.typeShapeReport`, `image.typeShapePreview` (5 new).
- Panel: `TypeShapeVerifySection` after Transform — catalogue
  search, document report, shape/warp preview, verify-all.

## Honest scope

- Pure layout maths uses measured word widths passed in; live
  shaping remains HarfBuzz (slice 6). Hyphenation is a
  vowel-group rule, not a language dictionary — partial.
- Warp fields match the named shapes, not byte-identical Adobe
  geometry; arc/arch live rendering is textPath (slice 6).
- Path booleans are exact grid coverage, not a vector boolean
  kernel producing new path data — partial.
- Variable-font axes, colour fonts, font matching stay §12
  decisions; not faked here.
