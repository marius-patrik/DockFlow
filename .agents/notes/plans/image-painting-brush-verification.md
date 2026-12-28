# Image slice 34 — Painting & Brush Verification (§49)

Contract for parity §49 in `.agents/notes/parity/photoshop.md`, verifying the
§7 Painting & Brush Engine surface. Follows the slice 30–33 pattern:
catalogue as data, pure engine, server probes, panel section,
auto-MCP procedures. No new dependencies, no profile special cases.
All processing server-side; the panel only renders server results.
Builds on the live brush stroke engine (`applyBrushStroke` in
`src/server/image-core.ts`) and existing dynamics/smoothing/symmetry
helpers (`src/lib/image-options.ts`).

Stacked on slice 33 (`agent/image-parity-slice33`, §48 type & shape,
383 image tools); slice 34 adds 5 procedures → 388 image tools.
Compound parity boxes stay unchecked by convention (688 → 700 open
with the 12 new §49 boxes).

## Scope

- `src/lib/image-painting/catalogue.ts` — 12-case catalogue (tip
  profile, dab spacing, shape dynamics, scattering, texture + dual
  brush, colour dynamics, transfer/build-up, smoothing, symmetry,
  mixer brush, eraser + bucket, gradient + pattern) with
  diacritics-folded search + summary, honest status per case.
- `src/lib/image-painting/brush-maths.ts` — pure brush maths:
  - tip alpha from normalised elliptical distance (size, hardness,
    roundness, angle, flip X/Y), pencil hard edge, wet-edge ring;
  - dab placement along a polyline by spacing % of diameter
    (arc-length walk, remainder carried across segments);
  - seeded RNG (mulberry32) so jitter is deterministic/replayable;
  - shape dynamics: size/angle/roundness jitter with control
    (off/fade/pen pressure/tilt/rotation), minimum diameter and
    roundness floors, flip jitter;
  - scattering: both-axes offsets scaled by diameter, count and
    count jitter;
  - texture modulation modes (multiply/subtract/darken/overlay/
    colour dodge/burn/linear burn/hard mix/height) with depth,
    minimum depth, invert; dual-brush second-tip mask combine;
  - colour dynamics: foreground/background jitter mix plus
    hue/saturation/brightness/purity jitter in HSL;
  - transfer: opacity/flow jitter, airbrush build-up accumulation
    `1-(1-a)^n`, opacity cap per stroke;
  - smoothing: pulled-string with radius, stroke catch-up on end,
    zoom-adjusted radius;
  - symmetry transforms: vertical, horizontal, dual axis,
    diagonal, parallel lines, radial/mandala segment rotations,
    circle, spiral, wavy;
  - mixer brush: wet/load/mix/flow reservoir maths — load
    depletion, clean, pickup from canvas colour;
  - eraser alpha (brush/pencil/block), magic-eraser/bucket
    tolerance match + contiguous flood coverage on a grid;
  - gradient parameter for linear/radial/angle/reflected/diamond,
    colour/opacity stops with midpoint, reverse/dither readout;
    pattern tile coordinate wrap with scale + angle.
- `src/server/image-painting-verify.ts` — server engine:
  - `paintingReport(doc)` — live document painting inventory:
    layers, masked layers, selection presence, paintable area;
  - `paintingProbe(id)` — deterministic fixture per case;
  - `verifyPainting()` — all probes, pass/fail evidence;
  - `paintingPreview(doc, symmetry, hardness)` — render a seeded
    dynamics stroke with symmetry server-side (sharp raw buffer),
    PNG preview + dab count + coverage.
- Procedures (auto-MCP): `image.paintingCatalogue`,
  `image.verifyPainting`, `image.paintingProbe`,
  `image.paintingReport`, `image.paintingPreview` (5 new).
- Panel: `PaintingVerifySection` after Type & shape — catalogue
  search, document report, symmetry/hardness preview, verify-all.
  Section strings land EN/CS/SK together (`image.paintingVerify.*`).

## Honest scope

- Jitter/scatter/colour dynamics are seeded deterministic maths
  matching the named controls, not byte-identical Adobe RNG streams
  — partial where Adobe's exact distribution is proprietary.
- Texture/dual-brush combine is tip-alpha maths over a supplied
  pattern value; sampled/erodible/bristle tip assets stay §7
  content work, not faked here.
- Mixer reservoir is the wet/load/mix/flow model over single
  colours; per-bristle canvas pickup is partial.
- Bucket/magic-eraser coverage is exact grid flood fill, matching
  the contiguous-tolerance semantics; anti-aliased edge fringe is
  partial.
- Pen pressure/tilt enter as control inputs; live stylus capture
  remains the interactive-surface tier (§42).
