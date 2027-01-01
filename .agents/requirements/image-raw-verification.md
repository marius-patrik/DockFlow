# Image Camera Raw panel-by-panel verification (§36, slice 21) <!-- req:image-raw-verification-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning checklist [photoshop.md](photoshop.md) §36. Every Camera Raw panel exists as data with its controls mapped to develop settings, the panel features are real server pixel work, and each panel is verified against a deterministic reference photo. <!-- req:image-raw-verification-0002 -->

## Panel catalogue (client-safe data) <!-- req:image-raw-verification-0003 -->

`plugins/image/functions/image-raw-panels.ts` is the single source of truth: <!-- req:image-raw-verification-0004 -->

- `RAW_PANELS`: the 14 §36 panels (Edit/Profile, Light, Colour, Effects, <!-- req:image-raw-verification-0005 -->
  Curve, Colour Mixer, Colour Grading, Detail, Optics, Geometry,
  Calibration, Masking, Heal, Crop/Presets/Snapshots) with controls
  `{ id, label, setting, status }` — `setting` is the `RawSettings` path
  the control drives; status is honest (`available` / `status` for
  camera-matching + creative profiles, lens-profile database breadth,
  filmstrip/sync, proprietary RAW decode).
- `LENS_PROFILES`: built-in lens correction profiles as data <!-- req:image-raw-verification-0006 -->
  (distortion / vignette / chromatic-aberration coefficients).
- `searchRawPanels(query)`, `rawPanelSummary()`, `histogramRegions()` <!-- req:image-raw-verification-0007 -->
  (Light panel histogram drag regions → slider mapping).

## Engine gaps closed this slice (`packages/server/src/image-raw.ts`) <!-- req:image-raw-verification-0008 -->

- **Point colour** (`settings.pointColor`): sampled hue centre + range <!-- req:image-raw-verification-0009 -->
  width, hue/saturation/luminance shifts weighted by hue distance.
- **AI masks** (`RawMask.kind` += `subject | sky | background | people | <!-- req:image-raw-verification-0010 -->
  objects | depth-range`): subject/sky/background/people/objects reuse
  the slice-8 segmentation engine; depth-range uses an estimated depth
  field (vertical position + blurred luminance) with centre/band.
  Mask overlay/refine/intersect ride the existing add/subtract/intersect
  + feather/invert machinery. <!-- req:image-raw-verification-0011 -->
- **Heal spots** (`settings.healSpots`): content-aware remove / heal / <!-- req:image-raw-verification-0012 -->
  clone spots with opacity and clone source offset; ring-sampled fill.
- **Red-eye spots** (`settings.redEyeSpots`): red-channel desaturation <!-- req:image-raw-verification-0013 -->
  inside the spot radius.
- **Crop** (`settings.crop`): fractional crop rect + straighten angle <!-- req:image-raw-verification-0014 -->
  applied in `developLayer` (output dimensions change); aspect presets
  are catalogue data.
- **Lens profiles** (`optics.lensProfile` + `optics.enableLensProfile`): <!-- req:image-raw-verification-0015 -->
  profile coefficients fold into distortion/vignette/CA correction.
- **Guided upright** (`geometry.guidedLines`): drawn lines' mean deviation <!-- req:image-raw-verification-0016 -->
  from horizontal/vertical becomes the rotation correction.
- **AI denoise / raw enhance** (`detail.aiDenoise`, `detail.rawEnhance`): <!-- req:image-raw-verification-0017 -->
  stronger edge-aware noise reduction; enhance = detail sharpening pass.
  Deterministic classical engines, same honest scope as slice 8.

All new fields are zod-bounded in `rawSettingsInput` / `rawMaskInput`; <!-- req:image-raw-verification-0018 -->
develop stays non-destructive (source PNG + settings + masks on layer).

## Verification <!-- req:image-raw-verification-0019 -->

`packages/server/src/image-raw-verification.ts`: <!-- req:image-raw-verification-0020 -->

- `referencePhoto()`: 96×72 deterministic fixture (sky gradient, subject <!-- req:image-raw-verification-0021 -->
  block, skin-tone + colour patches, seeded noise, red-eye dots).
- `verifyRawPanel(id)`: develops the reference with the panel's probe <!-- req:image-raw-verification-0022 -->
  settings/masks and asserts directional evidence (mean luminance,
  saturation, hue shift, edge energy, noise variance, mask locality,
  crop dimensions, spot change, XMP/preset round-trip, histogram bins).
- `verifyRawPanels()`: per-panel pass/fail with evidence strings. <!-- req:image-raw-verification-0023 -->

Procedures (auto-MCP): `image.rawPanelCatalogue`, <!-- req:image-raw-verification-0024 -->
`image.verifyRawPanels`, `image.rawPanelProbe`, `image.rawHistogram`.
Panel: Camera Raw panels & verification section (search, apply a panel's
probe develop to the active layer, verify-all evidence, histogram
readout). Compound § stay unchecked until every clause verifies.

## Preserved contract detail (former plan: image-raw-verification.md; disposition: preserved) <!-- req:image-raw-verification-0025 -->

Contract detail from the former plan that the rows above do not carry <!-- req:image-raw-verification-0026 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### Image slice 21 — Camera Raw panel-by-panel verification (§36) <!-- req:image-raw-verification-0027 -->

Contract for Photoshop parity §36 (`.agents/requirements/photoshop.md`): every Camera <!-- req:image-raw-verification-0028 -->
Raw panel exists as data with its controls mapped to develop settings, the
missing panel features are real server pixel work, and each panel is
verified against a deterministic reference photo.

`packages/client/src/lib/image-raw-panels.ts` is the single source of truth: <!-- req:image-raw-verification-0029 -->

readout). Compound §36 boxes stay unchecked until every clause verifies. <!-- req:image-raw-verification-0030 -->
