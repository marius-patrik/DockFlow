# Image slice 36 — Retouching & Repair Verification (§51)

Contract for parity §51 in `.agents/notes/parity/photoshop.md`, verifying the
§9 Retouching & Repair surface. Follows the slice 30–35 pattern:
catalogue as data, pure engine, server probes, panel section,
auto-MCP procedures. No new dependencies, no profile special cases.
All processing server-side; the panel only renders server results.

Stacked on slice 35 (`agent/image-parity-slice35`, §50 adjustments &
tone, 393 image tools); slice 36 adds 5 procedures → 398 image
tools. Compound parity boxes stay unchecked by convention
(712 → 724 open with the 12 new §51 boxes).

## Scope

- `src/lib/image-retouch/catalogue.ts` — 12-case catalogue (spot
  healing, healing brush, patch, content-aware move, content-aware
  fill, clone stamp, red eye, blur/sharpen/smudge, dodge/burn,
  sponge, dust/despeckle/reduce-noise, sampling + output targets)
  with diacritics-folded search + summary, honest status per case.
- `src/lib/image-retouch/retouch-maths.ts` — pure retouch maths over
  RGB triples / small pixel grids (0–255 floats):
  - spot healing: proximity match (annulus mean), create texture
    (deterministic seeded noise matched to annulus mean/std),
    content-aware candidate scoring by border continuity;
  - healing brush: diffusion model — source high-frequency texture
    over destination low-frequency colour, aligned vs fixed source
    offset tracking across strokes;
  - patch tool: source/destination direction, transparent mode
    (texture only), structure/colour adaptation weights;
  - content-aware move/extend: hole fill + placement composition,
    structure/colour adaptation blend;
  - content-aware fill: sampling-area modes (rectangular/custom/
    object), colour adaptation, rotation/scale/mirror candidate
    transforms scored against the hole border, output targets;
  - clone stamp: aligned/non-aligned source mapping, sample modes
    (current/current & below/all layers, ignore adjustment layers),
    clone-source transform (offset, scale, rotation, flip), overlay
    opacity/blend readout;
  - red eye: red-dominance pupil detection, pupil size + darken
    amount application;
  - blur/sharpen/smudge: strength-weighted box blur, unsharp mask
    with protect-detail threshold, smudge carry with finger
    painting (foreground colour injection);
  - dodge/burn: shadows/midtones/highlights range weights,
    exposure, protect-tones saturation guard, airbrush build-up;
  - sponge: saturate/desaturate flow, vibrance weighting toggle;
  - dust & scratches (radius + threshold median), despeckle
    (edge-preserving), reduce noise (strength/detail blend);
  - sampling + output: sample-all-layers composite order, ignore
    adjustment layers, output target validation (current/new
    layer/duplicate), remove-after-each-stroke toggle state.
- `src/server/image-retouch-verify.ts` — server engine:
  - `retouchReport(doc)` — live document retouch inventory: layer
    kinds, masked/clipped counts, colour mode/bit depth;
  - `retouchProbe(id)` — deterministic fixture per case;
  - `verifyRetouch()` — all probes, pass/fail evidence;
  - `retouchPreview(doc, tool, amount)` — server-rendered synthetic
    scene (gradient + blemish spots) with the chosen retouch tool
    applied, PNG preview + mean before/after.
- Procedures (auto-MCP): `image.retouchCatalogue`,
  `image.verifyRetouch`, `image.retouchProbe`,
  `image.retouchReport`, `image.retouchPreview` (5 new).
- Panel: `RetouchVerifySection` after Adjustments & tone —
  catalogue search, document report, tool/amount preview,
  verify-all. Section strings land EN/CS/SK together
  (`image.retouchVerify.*`).

## Honest scope

- Content-aware fill/move/healing use border-continuity candidate
  scoring over supplied patches — the documented adaptation model,
  not Adobe's proprietary PatchMatch synthesis; partial where that
  matters, never faked.
- Healing diffusion is the two-band (texture/colour) model;
  full Poisson gradient-domain solving stays live-pipeline work.
- Remove tool, Generative Fill/Expand/Upscale, sky replacement and
  neural retouch are server-model/licence decisions: status-only,
  not implemented or faked here (see §17).
- Clone/healing sampling maths is verified over layer descriptors;
  live stroke capture stays in the existing brush pipeline (§49).
