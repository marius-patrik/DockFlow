# Image slice 35 — Generators & asset export (§1)

Contract for parity §1 generator/export boxes. No new dependencies, no
profile special cases. Compound boxes stay unchecked until every clause
verifies; this slice annotates them with its scope. All processing is
server-side; the client renders the plan/results and sends parameters.
Pure rules live in `src/lib/image-generators.ts` so panel, server and
unit tests share one implementation.

## Shape

- `src/lib/image-generators.ts` — pure catalogue + rules:
  - Generator catalogue as data (layer-name syntax, auto-export,
    pipeline hooks, Export Layers/Artboards/Layer Comps, Quick Export,
    Export As formats, Export As quality/transparency/matte/metadata/
    colour), each with honest status (`handled` / `partial`) and the
    backing `image.*` procedure. Diacritics-folded search.
  - Layer-name parser: comma-separated multiple assets per layer;
    `name.png`, `200% name.jpg` scale prefix, `@2x` scale suffix,
    `name.png8` / `png24` / `png32`, `name.jpg-80` quality,
    `folder/name.png` subfolders. Invalid tokens produce diagnostics
    (unsupported format, bad scale/quality, empty base name, path
    escape, absolute path) instead of silently exporting.
  - Asset planner: per-layer assets with relative paths, exact
    duplicate removal, case-insensitive path-collision diagnostics
    (colliding assets are reported, never overwritten), hidden-layer
    opt-in, `<doc>-assets` default folder, stale-asset report
    (previously generated paths no longer planned; report only —
    user files are never deleted).
  - Export settings model: format (PNG/JPEG/GIF/SVG), scale
    (0.5x–4x presets plus custom, clamped 0.1x–8x), suffix, quality,
    transparency, matte colour, metadata policy
    (none/copyright/contact/all, slice 28), colour-space convert +
    embed profile (slice 29), trim, prefix; normalisation is
    junk-tolerant and `diffExportSettings` names changed keys.
  - Declarative generator pipeline hooks (the server-side equivalent
    of generator plugins): validated descriptors
    `{id, stage, action, value}` with stages
    `before-encode` / `after-encode` and actions `set-quality`,
    `set-scale`, `add-suffix`, `strip-metadata`, `embed-profile`,
    `skip-format`.
- `src/server/image-generators.ts` — server engine:
  - Per-account state beside the image documents
    (`_generators.json`): per-document enable flag + custom folder +
    last-run asset list (for the stale report), remembered Quick
    Export settings + location preference, registered hooks.
  - Encoders over the server composite of record: a layer asset
    composites that layer alone (visibility/opacity honoured as
    authored), artboards crop the composite, layer comps apply the
    comp's visibility/opacity state. PNG-8 is palette-encoded,
    JPEG honours quality + matte flattening, GIF is palette-encoded,
    trim removes uniform borders, scale resizes, metadata policy and
    ICC embed reuse the slice-28/29 engines for PNG/JPEG.
  - Writes go through the shared workspace-path guard
    (`resolveWorkspacePath` + `assertWorkspacePathAllowed`) under a
    caller-chosen workspace-relative folder; the default
    `<doc>-assets` folder lives beside the account's documents.
    Every file reports `{path, bytes, width, height}` or a per-file
    error; one failure never aborts the batch.
  - Artboards / layer comps also export to a multi-page PDF
    (one page per artboard/comp, pdf-lib, already a dependency).
  - Auto-export on change: enabling generators for a document runs
    them immediately; `runGenerators` is the debounced entry point
    the panel calls after edits while enabled (server state records
    the last run; stale paths are reported, not deleted).
- Procedures (auto-MCP): `image.generatorCatalogue`,
  `image.generatorPlan`, `image.setGeneratorsEnabled`,
  `image.runGenerators`, `image.exportLayersToFiles`,
  `image.exportArtboards`, `image.exportLayerComps`,
  `image.quickExport`, `image.exportAs`,
  `image.generatorHooks` (10 new).
- Panel: `GeneratorsSection` after Selection & masking — generator
  status + enable toggle + folder, planned asset list with
  diagnostics, run generators, export layers/artboards/comps
  (files or PDF), Quick Export with remembered format/location,
  Export As controls (format/scale/suffix/quality/transparency/
  matte/metadata/colour), hook list. Strings EN/CS/SK
  (`imageGenerators` keys).

## Honest scope

- SVG export is status-only: there is no vectoriser, so an `.svg`
  asset/export reports a per-file status error instead of wrapping
  raster pixels in an SVG shell.
- Adobe generator-plugin binary compatibility is status-only; the
  equivalent is the declarative server-side hook registry above
  (no native/UXP code, same stance as slice 22 plugins).
- Colour-space convert uses the slice-29 matrix conversion;
  metadata/ICC embedding covers PNG/JPEG (GIF carries neither).
- Compound §1 boxes stay unchecked until every clause verifies in
  the live client.
