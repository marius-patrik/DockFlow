# Vector slice 21 — Colour system depth (§8)

Status: built 2026-12-27 (parity 347 → 361/714, 14 boxes flipped). Parity: `.agents/notes/requirements/illustrator.md` §8
(swatches/colour definition, Colour Guide, Recolor/Edit Colours).
Gradient stops/annotator/freeform/mesh, patterns, eyedropper tool,
colour management/soft proof and licensed Pantone books stay annotated
open for later slices.

## Contract

### Model (`packages/client/src/lib/illustrator/model.ts`)

- `Swatch` gains optional definition fields, all back-compatible:
  `colorMode?: 'cmyk'|'rgb'|'hsb'|'web'|'lab'|'grayscale'`,
  `values?: number[]` (definition values in that mode; `color` stays
  the resolved hex every renderer reads), `alternate?: { mode:
  'lab'|'cmyk', values: number[] }` (spot proofing alternate),
  `tintOf?: string` + `tint?: number` (tint swatch of a global/spot
  parent; resolved colour follows the parent live),
  `registration?: boolean` (prints on all plates), `library?: string`.
- `VectorDocument.colorGroups?: { id, name, swatchIds, harmony? }[]`
  — named colour groups; a harmony-linked group regenerates its
  member colours from its first member (the base) by harmony rule.
- `VectorDocument.persistentSwatchLibraries?: string[]` — library
  names the user pinned open; persisted with the document.
- Normalisation junk-repairs swatches/groups (bad modes/values
  dropped, dangling tint/group refs dropped, duplicate ids renamed).

### Engine (`packages/client/src/lib/illustrator/colour-system.ts`, pure)

- Definition: `defineColor(mode, values)` → hex for CMYK/RGB/HSB/
  Web-safe RGB (snapped)/Lab/Grayscale; `colorValues(hex, mode)`;
  `labToHex`; `webSafeHex`; `gamutWarning(hex)` (CMYK-printable
  approximation + out-of-sRGB Lab detection via `labInGamut`).
- Swatches: `sortSwatches(swatches, 'name'|'kind'|'none')`,
  `duplicateSwatch`, `mergeSwatches(doc, keepId, mergeIds)` (paints
  and gradient stops repoint to the keeper, merged swatches removed),
  `setSwatchOptions(doc, id, patch)` (name/kind/global/mode/values/
  alternate; redefines resolved hex), `createTintSwatch(doc, parentId,
  tint)`, `resolveSwatchColor(doc, swatch)` (tint follows parent),
  `ensureRegistrationAndNone(doc)` (Registration + None swatches;
  None resolves to no paint on apply).
- Libraries: `SWATCH_LIBRARIES` built-in sets as data (Nature, Food,
  Web, Earth, Skin tones, Pastels, Neons, Metallics, CMYK process
  book — generic named sets; licensed Pantone/HKS/DIC/Toyo books are
  a licensing decision, not shipped data), `openSwatchLibrary(doc,
  libraryId)` (dedup by name+colour, tags `library`),
  `exportSwatchLibrary(doc, name?)` → `dockflow-swatch-library` JSON,
  `importSwatchLibrary(doc, json)` junk-refused,
  `setPersistentLibrary(doc, name, persistent)`.
- Groups: `createColorGroup`, `renameColorGroup`, `deleteColorGroup`
  (swatches kept), `addSwatchesToGroup`, `setGroupHarmony(doc,
  groupId, rule|null)` + `regenerateHarmonyGroup` (base = first
  member; members recoloured by rule, global links keep working).
- Colour Guide: `colourVariations(base, 'tints-shades'|'warm-cool'|
  'vivid-muted')`, `limitToSwatches(colors, swatches)` (nearest by
  Lab distance), base-from-artwork via existing `usedColors`.
- Recolor: `recolorAssign(doc, mapping, { preserveTints,
  preserveSpotGlobal })` (exact rows; preserve-tints maps tinted
  variants proportionally), `reduceColors(doc, count, sort?)`
  (deterministic greedy Lab clustering to N colours, merge report),
  `convertColors(doc, 'grayscale'|'spot'|'process')` (spot creates
  global spot swatches and links paints), `randomiseColors(doc,
  { order|brightness|saturation, seed })` deterministic.
- Edit Colours: `editColors(doc, op)` — adjust-balance (RGB channel
  shifts), blend-front-to-back / horizontally / vertically (by node
  stacking / bounds order), convert-cmyk/rgb/grayscale, invert,
  saturate(amount), overprint-black(threshold) sets `overprint` on
  near-black fills/strokes.

### Server (`packages/server/src/illustrator-colour.ts`)

Procedures spread into `illustratorRouter` (auto-MCP):
`colourDefine`, `swatchOp` (duplicate/merge/options/tint/
registration-none/sort readout), `swatchLibrary` (catalogue/open/
export/import/persistent), `colorGroupOp`, `colourGuide`
(harmony + variations + limit), `recolorArtwork` (assign/reduce/
convert/randomise), `editColors`. Zod-bounded, document in/out like
sibling slices.

### Panel (`packages/client/src/components/illustrator/ColourPanel.tsx`)

New Colour sidebar section beside Swatches: swatch view controls
(grid/list, thumbnail size, sort name/kind) live in the Swatches
panel; Colour panel carries mode sliders + hex + spectrum bar +
gamut warning for the active fill, tint slider for global/spot
selection, libraries browser (open/persistent/export/import),
colour groups, Colour Guide variations + limit-to-library, and
Recolor/Edit Colours controls. No profile special cases, no new
dependencies.
