# Image slice 38 — Export extras (§1)

Contract for the remaining §1 export boxes after slice 35 (generators):
colour lookup table export, Package/collect, paths to Illustrator.
Slices 32–37 (§47–§52 verification) and the generators slice (also
numbered 35) already landed on dev, so this is slice 38. Compound
boxes stay unchecked; this slice annotates them with its scope. All
processing is server-side. No new dependencies.

## Shape

- `src/lib/image-export-extras.ts` — pure catalogue + rules:
  - 6-case catalogue with honest status + backing `image.*` procedure.
  - LUT grid bake (size 2–64, default 33, red-fastest), `.cube`
    formatter, `.3dl` formatter (12-bit, shaper header), format
    status (`.look` proprietary binary = status-only, `.icc` profile
    export lives in slice 29 colour section).
  - Package planner from layer metadata: linked/embedded/stock
    assets, deduped package names, collectable flags, warnings
    (missing linked ref, unlicensed stock, fonts reported not
    copied), fonts aggregation (family/styles/sizes/layers),
    manifest text.
  - Paths: SVG path data + EPS (PostScript, y-flip, cubic segments).
- `src/server/image-export-extras.ts` — server engine:
  - `exportColourLookup`: bakes the visible adjustment stack through
    `applyAdjustmentPixel`, opacity-blended like the composite;
    mask/clipping/blend-mode caveats returned as warnings; identity
    LUT + warning when no adjustment layers are visible.
  - `packageDocument`: writes `<doc>-package/` (or a
    workspace-guarded custom folder) with `Links/` (linked files
    copied through `workspace-path` guard, embedded smart sources
    written from stored PNG), `package-manifest.txt/.json`,
    `fonts-report.txt`; per-asset status + errors, never throws on
    a single missing link.
  - `exportPaths`: PDF-compatible `.ai` (pdf-lib, cubic segments
    sampled) or `.eps` text; refuses documents with no work paths.
- Router: `image.exportExtrasCatalogue` (query),
  `image.exportColourLookup`, `image.packageDocument`,
  `image.exportPaths` (mutations) — auto-MCP projected.
- Panel: `ExportExtrasSection` (LUT format/size adjustable, package
  folder, paths format; downloads via blob), EN/CS/SK i18n.

## Verification

- Unit: `tests/unit/image-export-extras.test.ts` (bake identity/
  invert/clamp, cube/3dl shape, package dedupe/fonts/manifest,
  EPS/SVG paths).
- Smoke: `scripts/image-smoke.ts` slice-38 block (catalogue, invert
  LUT contents, 3dl, .ai PDF magic, EPS curveto, package files,
  MCP projection names).
- Not live-verified in Patrik's client.
