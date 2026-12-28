# Image slice 35 — Adjustments & Tone Verification (§50)

Contract for parity §50 in `.agents/notes/parity/photoshop.md`, verifying the
§11 Colour, Tone & Adjustments surface. Follows the slice 30–34
pattern: catalogue as data, pure engine, server probes, panel
section, auto-MCP procedures. No new dependencies, no profile
special cases. All processing server-side; the panel only renders
server results. Builds on the live adjustment layers
(`image.addAdjustmentLayer` / `image.adjust`, 23 adjustment types)
and histogram (`image.histogram`).

Stacked on slice 34 (`agent/image-parity-slice34`, §49 painting &
brush, 388 image tools); slice 35 adds 5 procedures → 393 image
tools. Compound parity boxes stay unchecked by convention
(700 → 712 open with the 12 new §50 boxes).

## Scope

- `src/lib/image-adjustments/catalogue.ts` — 12-case catalogue
  (brightness/contrast, levels, curves, exposure, hue/saturation +
  vibrance, colour balance, black & white + photo filter, channel
  mixer + selective colour, invert/posterize/threshold/gradient
  map, shadows/highlights + HDR toning, match/replace/equalize/
  auto, apply image + calculations) with diacritics-folded search
  + summary, honest status per case.
- `src/lib/image-adjustments/tone-maths.ts` — pure tone maths over
  RGB triples (0–255 floats, alpha untouched by callers):
  - brightness/contrast modern (pivot 127.5, contrast factor) and
    legacy (linear slope/offset) formulas;
  - levels: input black/white + gamma + output black/white per
    channel, 256-entry LUT builder, histogram + auto-levels clip %
    endpoints (per-channel and monochrome), eyedropper target
    remap (black/grey/white point solve);
  - curves: monotone cubic (Fritsch–Carlson) through control
    points, LUT builder, draw-curve smoothing, pencil-to-points
    simplification (Douglas–Peucker), preset curve point sets;
  - exposure/offset/gamma in linear float (HDR >1 preserved);
  - HSL conversion, hue/saturation master + per-range
    (reds…magentas) weights with overlap, colourize, vibrance
    (saturation-aware) vs saturation;
  - colour balance shadows/midtones/highlights weights with
    preserve-luminosity rescale;
  - black & white per-colour mix + tint + preset filters; photo
    filter colour/density with preserve luminosity;
  - channel mixer matrix + constant + monochrome; selective
    colour CMYK relative/absolute per colour range; colour lookup
    trilinear 3D LUT sampling (small cube);
  - invert, posterize, threshold, gradient map (stops, reverse,
    dither readout), desaturate;
  - shadows/highlights amount/tone/colour-correction/midtone
    contrast/clip over a luminance mask (radius blur is the
    caller's mask — partial), HDR toning methods (exposure &
    gamma, highlight compression, equalize histogram, local
    adaptation strength/detail approximation);
  - match colour (mean/std transfer per channel, luminance/colour
    intensity, fade, neutralize), replace colour (fuzziness
    weight + HSL transform), equalize (CDF LUT), auto tone /
    contrast / colour endpoint policies, variations step;
  - apply image / calculations: source channel select + invert,
    blend modes (multiply/screen/overlay/add/subtract/difference),
    opacity, mask channel, preserve transparency, result target
    validation; adjustment-layer composition (clip scope, mask,
    blend, opacity) as an alpha-weighted mix.
- `src/server/image-adjustments-verify.ts` — server engine:
  - `adjustmentsReport(doc)` — live document adjustment inventory:
    adjustment layers by type, clipped/masked counts, colour
    mode/bit depth;
  - `adjustmentsProbe(id)` — deterministic fixture per case;
  - `verifyAdjustments()` — all probes, pass/fail evidence;
  - `adjustmentsPreview(doc, adjustment, amount)` — server-rendered
    test chart (grey ramp + colour patches) with the chosen
    adjustment applied to the right half (sharp raw buffer), PNG
    preview + mean before/after.
- Procedures (auto-MCP): `image.adjustmentsCatalogue`,
  `image.verifyAdjustments`, `image.adjustmentsProbe`,
  `image.adjustmentsReport`, `image.adjustmentsPreview` (5 new).
- Panel: `AdjustmentsVerifySection` after Painting & brush —
  catalogue search, document report, adjustment/amount preview,
  verify-all. Section strings land EN/CS/SK together
  (`image.adjustmentsVerify.*`).

## Honest scope

- Formulas match the named controls' documented semantics;
  Adobe's exact internal curves (legacy brightness/contrast
  constants, vibrance weighting, shadows/highlights radius blur)
  are proprietary — partial where that matters, never faked.
- Shadows/highlights operates on a supplied luminance mask;
  radius-scale blur of the mask stays the live layer pipeline's
  job. HDR local adaptation is the strength/detail approximation,
  not Adobe's bilateral filter.
- Match colour transfers per-channel mean/std statistics (the
  documented model); target-statistics refinement is partial.
- Colour lookup samples a supplied 3D LUT cube trilinearly;
  .cube/ICC profile parsing stays §14/§44 content work.
- Adjustment-layer composition maths is verified as an
  alpha-weighted mix; live re-render stays in the existing
  adjustment-layer pipeline.
