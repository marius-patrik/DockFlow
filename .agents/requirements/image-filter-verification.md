# Image filter-by-filter verification (§35, slice 20) <!-- req:image-filter-verification-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning checklist [photoshop.md](photoshop.md) §35. Every named filter exists as a real server pixel engine, runs destructively and as a smart filter, and is verified against a deterministic reference image. <!-- req:image-filter-verification-0002 -->

## Catalogue (client-safe data) <!-- req:image-filter-verification-0003 -->

`plugins/image/functions/image-filter-catalogue.ts` is the single source of truth: <!-- req:image-filter-verification-0004 -->

- `FILTER_GROUPS`: the 14 §35 groups (Blur, Blur Gallery, Distort, Noise, <!-- req:image-filter-verification-0005 -->
  Pixelate, Render, Sharpen, Stylize, Other, Artistic, Brush Strokes,
  Sketch, Texture, Workspaces) with `[id, label]` entries — 115 filters.
- `FILTER_CATALOGUE`: flat entries `{ id, label, group, defaults }` where <!-- req:image-filter-verification-0006 -->
  `defaults` are the `FilterParams` the verification probe and the panel
  apply with (radius/amount/angle/threshold/cellSize/center/seed/offset/
  kernel as relevant).
- `searchFilters(query)`, `filterCatalogueSummary()` for panel + MCP. <!-- req:image-filter-verification-0007 -->

The 47 classic filters from slice 4 keep their ids/engine <!-- req:image-filter-verification-0008 -->
(`packages/server/src/image-filters.ts`). The 68 gallery filters added this slice
live in `packages/server/src/image-filter-gallery.ts`; `FilterId` is the union and
`applyFilterRaw` delegates, so destructive apply, smart-filter stacks,
actions, batch and the compositor all gain every filter unchanged.
`filterIdInput` (zod) in `packages/server/src/image.ts` lists the same ids.

## Gallery engine <!-- req:image-filter-verification-0009 -->

Deterministic (seeded), selection-aware via the existing mask blend in <!-- req:image-filter-verification-0010 -->
`applyFilterRaw`, alpha-preserving on opaque input. Families:

- Blur Gallery: variable-blur blends (lens/shape/field/iris/tilt-shift/ <!-- req:image-filter-verification-0011 -->
  path/spin) over a box-blurred copy with per-pixel weight fields.
- Distort: displace (luminance-derived offset field), glass (cellular <!-- req:image-filter-verification-0012 -->
  refraction), ocean ripple (dual sine field).
- Pixelate/Render/Stylize/Other: colour halftone (per-channel angled dot <!-- req:image-filter-verification-0013 -->
  screens), fibers (stretched noise), lighting effects (spot + ambient),
  flame / picture frame / tree (procedural render over the layer),
  extrude (block depth shading), oil paint (quantise + directional smear),
  tiles (offset tile grid with grout), HSB/HSL (channel remap).
- Artistic / Brush Strokes / Sketch / Texture: compositions of posterise, <!-- req:image-filter-verification-0014 -->
  edge maps, directional stroke smear, halftone/paper textures and
  foreground/background-style monochrome treatments, each with distinct
  parameters so no two filters produce identical output on the reference.
- Workspaces as filters: adaptive wide angle (barrel correction), camera <!-- req:image-filter-verification-0015 -->
  raw filter (clarity/vibrance develop pass), lens correction (distortion
  + vignette + chromatic aberration), liquify (forward-warp field), <!-- req:image-filter-verification-0016 -->
  vanishing point (perspective remap). The full workspaces remain the <!-- req:image-filter-verification-0017 -->
  Camera Raw / retouch surfaces; these are their one-shot filter forms.

Honest scope: artistic/sketch/texture filters are deterministic <!-- req:image-filter-verification-0018 -->
approximations of Adobe's proprietary algorithms, verified by behaviour
(changes the reference, deterministic, smart = attenuated, mask-respecting),
not pixel-identical output. Compound § stay unchecked.

## Verification <!-- req:image-filter-verification-0019 -->

`packages/server/src/image-filter-verification.ts`: <!-- req:image-filter-verification-0020 -->

- `referenceImage()`: 96×72 deterministic fixture (gradient, shapes, <!-- req:image-filter-verification-0021 -->
  checker, seeded noise, opaque).
- `verifyFilter(id)`: destructive run (changed-pixel share, determinism <!-- req:image-filter-verification-0022 -->
  across two runs, alpha preserved), smart run at 50% opacity (mean abs
  diff strictly below destructive), masked run (left-half mask leaves the
  right half byte-identical).
- `verifyFilters(group?)`: per-group pass/fail with evidence strings. <!-- req:image-filter-verification-0023 -->

Procedures (auto-MCP): `image.filterCatalogue`, `image.verifyFilters`, <!-- req:image-filter-verification-0024 -->
`image.filterProbe`. Panel: Filter gallery & verification section
(search, apply destructive/smart to active layer, verify-all evidence);
the existing filter select lists the full catalogue.

## Preserved contract detail (former plan: image-filter-verification.md; disposition: preserved) <!-- req:image-filter-verification-0025 -->

Contract detail from the former plan that the rows above do not carry <!-- req:image-filter-verification-0026 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### Image slice 20 — filter-by-filter verification (§35) <!-- req:image-filter-verification-0027 -->

Contract for Photoshop parity §35 (`.agents/requirements/photoshop.md`): every named <!-- req:image-filter-verification-0028 -->
filter exists as a real server pixel engine, runs destructively and as a
smart filter, and is verified against a deterministic reference image.

`packages/client/src/lib/image-filter-catalogue.ts` is the single source of truth: <!-- req:image-filter-verification-0029 -->

  Sketch, Texture, Workspaces) with `[id, label]` entries — 113 filters. <!-- req:image-filter-verification-0030 -->

not pixel-identical output. Compound §35 boxes stay unchecked. <!-- req:image-filter-verification-0031 -->
