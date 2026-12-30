# Image Camera Raw panel-by-panel verification (§36, slice 21)

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning checklist [photoshop.md](photoshop.md) §36. Every Camera Raw panel exists as data with its controls mapped to develop settings, the panel features are real server pixel work, and each panel is verified against a deterministic reference photo.

## Panel catalogue (client-safe data)

`plugins/image/functions/image-raw-panels.ts` is the single source of truth:

- `RAW_PANELS`: the 14 §36 panels (Edit/Profile, Light, Colour, Effects,
  Curve, Colour Mixer, Colour Grading, Detail, Optics, Geometry,
  Calibration, Masking, Heal, Crop/Presets/Snapshots) with controls
  `{ id, label, setting, status }` — `setting` is the `RawSettings` path
  the control drives; status is honest (`available` / `status` for
  camera-matching + creative profiles, lens-profile database breadth,
  filmstrip/sync, proprietary RAW decode).
- `LENS_PROFILES`: built-in lens correction profiles as data
  (distortion / vignette / chromatic-aberration coefficients).
- `searchRawPanels(query)`, `rawPanelSummary()`, `histogramRegions()`
  (Light panel histogram drag regions → slider mapping).

## Engine gaps closed this slice (`packages/server/src/image-raw.ts`)

- **Point colour** (`settings.pointColor`): sampled hue centre + range
  width, hue/saturation/luminance shifts weighted by hue distance.
- **AI masks** (`RawMask.kind` += `subject | sky | background | people |
  objects | depth-range`): subject/sky/background/people/objects reuse
  the slice-8 segmentation engine; depth-range uses an estimated depth
  field (vertical position + blurred luminance) with centre/band.
  Mask overlay/refine/intersect ride the existing add/subtract/intersect
  + feather/invert machinery.
- **Heal spots** (`settings.healSpots`): content-aware remove / heal /
  clone spots with opacity and clone source offset; ring-sampled fill.
- **Red-eye spots** (`settings.redEyeSpots`): red-channel desaturation
  inside the spot radius.
- **Crop** (`settings.crop`): fractional crop rect + straighten angle
  applied in `developLayer` (output dimensions change); aspect presets
  are catalogue data.
- **Lens profiles** (`optics.lensProfile` + `optics.enableLensProfile`):
  profile coefficients fold into distortion/vignette/CA correction.
- **Guided upright** (`geometry.guidedLines`): drawn lines' mean deviation
  from horizontal/vertical becomes the rotation correction.
- **AI denoise / raw enhance** (`detail.aiDenoise`, `detail.rawEnhance`):
  stronger edge-aware noise reduction; enhance = detail sharpening pass.
  Deterministic classical engines, same honest scope as slice 8.

All new fields are zod-bounded in `rawSettingsInput` / `rawMaskInput`;
develop stays non-destructive (source PNG + settings + masks on layer).

## Verification

`packages/server/src/image-raw-verification.ts`:

- `referencePhoto()`: 96×72 deterministic fixture (sky gradient, subject
  block, skin-tone + colour patches, seeded noise, red-eye dots).
- `verifyRawPanel(id)`: develops the reference with the panel's probe
  settings/masks and asserts directional evidence (mean luminance,
  saturation, hue shift, edge energy, noise variance, mask locality,
  crop dimensions, spot change, XMP/preset round-trip, histogram bins).
- `verifyRawPanels()`: per-panel pass/fail with evidence strings.

Procedures (auto-MCP): `image.rawPanelCatalogue`,
`image.verifyRawPanels`, `image.rawPanelProbe`, `image.rawHistogram`.
Panel: Camera Raw panels & verification section (search, apply a panel's
probe develop to the active layer, verify-all evidence, histogram
readout). Compound §36 boxes stay unchecked until every clause verifies.
