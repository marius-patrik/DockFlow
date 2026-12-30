# Image filter-by-filter verification (§35, slice 20)

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning checklist [photoshop.md](photoshop.md) §35. Every named filter exists as a real server pixel engine, runs destructively and as a smart filter, and is verified against a deterministic reference image.

## Catalogue (client-safe data)

`plugins/image/functions/image-filter-catalogue.ts` is the single source of truth:

- `FILTER_GROUPS`: the 14 §35 groups (Blur, Blur Gallery, Distort, Noise,
  Pixelate, Render, Sharpen, Stylize, Other, Artistic, Brush Strokes,
  Sketch, Texture, Workspaces) with `[id, label]` entries — 115 filters.
- `FILTER_CATALOGUE`: flat entries `{ id, label, group, defaults }` where
  `defaults` are the `FilterParams` the verification probe and the panel
  apply with (radius/amount/angle/threshold/cellSize/center/seed/offset/
  kernel as relevant).
- `searchFilters(query)`, `filterCatalogueSummary()` for panel + MCP.

The 47 classic filters from slice 4 keep their ids/engine
(`packages/server/src/image-filters.ts`). The 68 gallery filters added this slice
live in `packages/server/src/image-filter-gallery.ts`; `FilterId` is the union and
`applyFilterRaw` delegates, so destructive apply, smart-filter stacks,
actions, batch and the compositor all gain every filter unchanged.
`filterIdInput` (zod) in `packages/server/src/image.ts` lists the same ids.

## Gallery engine

Deterministic (seeded), selection-aware via the existing mask blend in
`applyFilterRaw`, alpha-preserving on opaque input. Families:

- Blur Gallery: variable-blur blends (lens/shape/field/iris/tilt-shift/
  path/spin) over a box-blurred copy with per-pixel weight fields.
- Distort: displace (luminance-derived offset field), glass (cellular
  refraction), ocean ripple (dual sine field).
- Pixelate/Render/Stylize/Other: colour halftone (per-channel angled dot
  screens), fibers (stretched noise), lighting effects (spot + ambient),
  flame / picture frame / tree (procedural render over the layer),
  extrude (block depth shading), oil paint (quantise + directional smear),
  tiles (offset tile grid with grout), HSB/HSL (channel remap).
- Artistic / Brush Strokes / Sketch / Texture: compositions of posterise,
  edge maps, directional stroke smear, halftone/paper textures and
  foreground/background-style monochrome treatments, each with distinct
  parameters so no two filters produce identical output on the reference.
- Workspaces as filters: adaptive wide angle (barrel correction), camera
  raw filter (clarity/vibrance develop pass), lens correction (distortion
  + vignette + chromatic aberration), liquify (forward-warp field),
  vanishing point (perspective remap). The full workspaces remain the
  Camera Raw / retouch surfaces; these are their one-shot filter forms.

Honest scope: artistic/sketch/texture filters are deterministic
approximations of Adobe's proprietary algorithms, verified by behaviour
(changes the reference, deterministic, smart = attenuated, mask-respecting),
not pixel-identical output. Compound §35 boxes stay unchecked.

## Verification

`packages/server/src/image-filter-verification.ts`:

- `referenceImage()`: 96×72 deterministic fixture (gradient, shapes,
  checker, seeded noise, opaque).
- `verifyFilter(id)`: destructive run (changed-pixel share, determinism
  across two runs, alpha preserved), smart run at 50% opacity (mean abs
  diff strictly below destructive), masked run (left-half mask leaves the
  right half byte-identical).
- `verifyFilters(group?)`: per-group pass/fail with evidence strings.

Procedures (auto-MCP): `image.filterCatalogue`, `image.verifyFilters`,
`image.filterProbe`. Panel: Filter gallery & verification section
(search, apply destructive/smart to active layer, verify-all evidence);
the existing filter select lists the full catalogue.
