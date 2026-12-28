# Image slice 31 — Layers & Compositing Verification (§46)

Contract for parity §46 in `.agents/notes/parity/photoshop.md`. Follows the
slice 27–30 pattern: catalogue as data, pure engine, server probes,
panel section, auto-MCP procedures. No new dependencies, no profile
special cases. All processing server-side (Patrik rule); the panel
only renders server results.

## Scope

- `src/lib/image-layers/catalogue.ts` — 12-case catalogue (blend
  modes, opacity/fill, clipping, groups, blend-if, channels,
  knockout, isolation) with diacritics-folded search + summary,
  each case naming its backing `image.*` procedure and honest status.
- `src/lib/image-layers/blend-maths.ts` — pure RGBA engine over
  `Float32Array` (0..1, straight alpha):
  - all 27 Photoshop layer blend modes (normal/dissolve through
    hue/saturation/color/luminosity) with PDF/Photoshop formulae,
    plus behind/clear paint modes;
  - Porter-Duff source-over with partial alpha both sides;
  - opacity vs fill-opacity separation (fill scales layer content,
    styles keep layer opacity — modelled as two alpha factors);
  - clipping: clipped layer alpha multiplied by base alpha;
  - blend-if: this-layer / underlying-layer luminance and per-channel
    split sliders with feathered ramps;
  - channel restrictions (blend into R/G/B subsets only);
  - knockout shallow/deep alpha removal;
  - deterministic dissolve hash dither.
- `src/lib/image-layers/stack.ts` — layer-stack evaluator:
  - ordered stack with visibility, opacity, fill, blend mode, mask;
  - groups: pass-through (children blend with backdrop) vs isolated
    (group composited first, then blended as one);
  - clipping chains (consecutive clipped layers share base alpha);
  - adjustment-layer scoping (clipped adjustment affects only base);
  - flatten / merge-visible / merge-down equivalence checks;
  - stack statistics: coverage, transparent fraction, mean colour.
- `src/server/image-layers.ts` — server engine:
  - `layersReport(doc)` — live document layer inventory: kinds,
    blend modes in use, clipped/grouped counts, opacity/fill,
    composite statistics from the real composite;
  - `layersProbe(id)` — deterministic fixture per catalogue case;
  - `verifyLayers()` — all probes, pass/fail evidence;
  - `blendPreview(doc, mode, opacity)` — re-blend the top visible
    layer over the composite beneath it server-side, PNG preview.
- Procedures (auto-MCP): `image.layersCatalogue`,
  `image.verifyLayers`, `image.layersProbe`, `image.layersReport`,
  `image.blendPreview` (5 new).
- Panel: `LayersSection` after Selection — catalogue search,
  document layer report, blend-mode preview picker with server
  preview, verify-all evidence.

## Honest scope

- Blend maths is 8-bit-equivalent float maths in sRGB, matching the
  existing compositor; 16/32-bit float pipeline stays §27.
- Dissolve is deterministic hash dither (reproducible exports),
  stated in the catalogue.
- Blend-if / knockout / channel restrictions are engine + probe
  verified; wiring them into the live layer model is a follow-up,
  stated as partial where the catalogue says so.
- Group isolation is evaluated by the stack engine; the live
  compositor's group handling is reported, not silently assumed.
