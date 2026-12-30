# Image Editor — Adobe Photoshop Parity Checklist

## Implemented requirements

Status: partial (PRD §5.14). The Photoshop-parity raster editor
(panel id `image`) is live; the checklist below holds compound
boxes that flip only when every clause verifies, so slice landing
and box counts stay distinct. Counted boxes at the last contract
extraction: 4 checked / 744 open. The implemented-surface summary
is [image.md](image.md); this section is the exact contract
extracted from the master plan, merged and deduplicated, with
status checked against code. Future remainder, open decisions and
honest partials are not in this section; open clauses live in the
checklist boxes below.

### Contract — panel, routing and chrome

- Panel id `image`, one panel instance per open document
  (`image:<docId>` tab params, where `docId` is the server
  document id), so Dockview tabs, pinned apps, saved layouts and
  session restore work unchanged. The panel chunk is lazy-loaded;
  EN/CS/SK throughout.
- File routing: `.psd .psb .png .jpg .jpeg .webp .tif .tiff .gif
  .bmp .tga .ico .avif .heic .heif .jxl .exr .hdr .dng`, camera
  RAW extensions (`.cr2 .cr3 .nef .arw .orf .rw2 .raf .pef .srw`)
  and `.svg .eps .pdf` (rasterise/place choice; PDF keeps the
  Document panel as default with "Open in Image" as alternate)
  route here from Explorer, omnibar, drag-drop and clipboard
  paste. Content sniffing (magic bytes) wins over extension.
  "New image…" creates a server document immediately
  (account-owned, autosaved); file association is added on first
  Save As.
- No secondary header inside the panel. Global-toolbar actions
  carry New, Open, Save, Export As, Undo, Redo, zoom and proof
  toggle; focused-target actions serve the active tool, layer and
  selection (Select and Mask, Inverse, Feather, Save Selection;
  Duplicate, Merge Down, Convert to Smart Object, Rasterize; type
  font/size/colour quick controls). The options bar is a
  focused-target contribution row; the panel itself contains
  canvas, tool strip and dockable side panels.
- Context-menu target types `image-layer`, `image-selection`,
  `image-path`, `image-guide`, `image-artboard`, `image-channel`
  and `image-canvas` register through `useContextActions` +
  `ctxAttrs`, customisable through `general.contextMenu`. The
  omnibar exposes every menu command, tool, adjustment, filter,
  preset, recent file and layer name. Keybindings register under
  the `image.*` namespace with the Photoshop default set,
  rebindable and conflict-checked; single-key tool shortcuts are
  active only while the panel has focus and no text field is
  editing. Status contributions carry zoom, document size, colour
  mode/depth, profile, cursor position/colour, save state and
  server job progress.

### Contract — settings and profile layers

- The preferences model has 15 categories (general, interface,
  workspace, tools, history/cache, file handling, performance,
  cursors, transparency/gamut, units/rulers, guides/grid/slices,
  plug-ins, type, 3D, technology previews) with defaults,
  clamping, diff-from-defaults and per-category/all reset,
  persisted per account. Seven built-in workspaces
  (Essentials/3D/Graphic and Web/Motion/Painting/Photography/
  Typography) sit over the panel catalogue with custom workspace
  save/delete/reset, menu customisation (hide + colour) and
  shortcut sets with conflict detection and `.kys` export/import.
- Colour settings, workspaces, keyboard/menu/toolbar
  customisation and presets (brushes, swatches, gradients,
  patterns, styles, actions, tool presets) persist per account
  with a localStorage mirror. Per-document state (zoom, scroll,
  active layer/tool, panel layout, guides visibility, proof
  setup) persists with the document record and restores per
  account. The Dockflow shell profiles, theme vars and keybindings
  remain the outer customisation layer.

### Contract — document model and persistence

- Documents are server-side and file-backed per account under
  `data/image-docs/<userId>/` (document JSON plus history), with
  collaboration state under `data/image-collab/<documentId>.json`;
  per-account state files (`_workspace.json`, `_tool-options.json`,
  `_presets.json`, `_preset-content.json`) sit beside the
  documents and are excluded from the document list.
- The layer tree is structured data: kind (raster, group,
  adjustment, fill, type, shape, smart object, frame, artboard,
  video, 3D), blend mode, opacity/fill, raster and vector masks,
  clipping, locks, colour label, layer styles, smart filters and
  transform. Adjustment, fill, type and shape layers store
  parameters with a server-rendered PNG cache, so masks, styles,
  clipping and smart filters compose unchanged; rasterize drops
  the parameters. The document record carries canvas size,
  resolution, colour mode and bit depth, working profile,
  artboards, guides, slices, channels, paths, layer comps,
  metadata (EXIF/XMP/IPTC), colour samplers, notes, history and
  AI provenance (operations + model versions).
- The tile engine works in 256px tiles with dirty-rect tiles,
  per-tile checksums, tile render and a mip pyramid with zoom
  level pick; PSB/PSD canvas limits and layer-bounds-beyond-canvas
  are reported. The operation journal plus recovery to the last
  consistent state, a deterministic render checksum on the
  versioned engine, and a background export job queue (progress,
  cancel, result download, per-document isolation) are the
  reliability contract.
- Every edit is a typed `image.*` tRPC operation validated
  server-side and auto-projected as an MCP tool (ADR-0028), shared
  by the client, actions/scripts, batch and collaboration — one
  mechanism, four consumers. Procedures are session-gated and
  scoped to the owning account, with collaboration roles enforced
  (viewer read, commenter comment, editor edit, owner
  share/delete).

### Contract — compositing, history and colour

- The server compositor evaluates the layer tree bottom-up:
  blend modes (all 27 plus Behind/Clear with PDF formulae),
  opacity versus fill separation, deterministic dissolve,
  clipping chains, group pass-through versus isolated semantics,
  adjustment scoping, merge/flatten equivalence, Blend If split
  sliders, channel restrictions and knockout. The compositing
  order of operations, gamma-correct linear-light blending,
  ordered Bayer dithering on depth reduction and the 8/16/32-bit
  precision paths are specified as data and verified against
  independent reference formulas.
- History is labelled states with click-to-revert jump, options
  (states cap, auto first snapshot, snapshot on save, non-linear
  branch, visibility-undoable flag), purge, snapshots
  (full/merged/layer, rename/delete/restore, new document from
  snapshot), history and art-history brush from a snapshot source,
  and an edit log. Undo in collaboration covers the user's own
  operations; co-editing is presence heartbeat plus an exclusive
  expiring edit lock over shared-document editing.
- Colour modes are RGB, gray, CMYK, Lab, indexed, duotone,
  bitmap and multichannel, with assign/convert working spaces
  (sRGB, Adobe RGB, ProPhoto, Display P3; four intents), binary
  ICC v2 matrix profiles with JPEG APP2 / PNG iCCP embedding,
  mismatch policy, proof presets, gamut statistics, separations
  and ink limits. Authored profiles convert; unknown
  third-party CMYK/gray/LUT profiles refuse by name rather than
  converting approximately. Adobe's CMYK profiles and Pantone
  libraries are licensed data and are not redistributed; open
  profiles ship and user-supplied profiles and colour books load.

### Contract — rendering and latency tiers

- The client renders server composite tiles on a WebGPU tile
  renderer (256px tiles) plus client-side chrome only: marching
  ants, transform handles, guides/grid/rulers, brush cursor ring,
  path anchors, comment pins and remote presence. Pan/zoom is a
  client transform of received tiles with progressive refinement;
  stale tiles scale as placeholders until replaced. Panels are
  React views over the server layer tree, updated by diffs.
- Tier 0, server authoritative: adjustments, filters, selections,
  layer ops, transforms on commit, colour conversion, RAW, AI and
  import/export send the operation to the server, which applies
  it and returns dirty composite tiles; long operations run as
  server jobs with progress and cancel.
- Tier 1, optimistic preview with server reconcile: brush,
  eraser, clone/heal preview, liquify, transform and crop drags
  stream pointer samples to the server batched per animation
  frame; the client stamps a provisional preview from the brush
  tip sprite and colour the server issued (a stamp, not a brush
  engine), the server runs the real brush engine on the same
  samples and streams authoritative dirty tiles, and preview dabs
  under reconciled tiles are discarded. On pointer-up the stroke
  commits as one journal operation. The server result is the only
  thing saved, exported or seen by collaborators.
- Tier 2, GPU compositing: compositing runs on the server;
  identical results across CPU/GPU paths are a verification
  requirement. Client-side document compositing is out (ADR-0017).
  Offline operations queue client-side and replay on reconnect,
  with conflicts resolved server-side by journal order.

### Contract — settled dependency decisions

These picks are settled and in code; they are not open decisions.

| Area | Settled choice | Evidence in code |
| --- | --- | --- |
| Client tile rendering | WebGPU tile renderer | panel renderer, slice 1 |
| PSD/PSB read/write | `ag-psd`, with a PSD/PSB fidelity report (30k limit guidance, per-feature preserved/partial/flattened/status) | `ag-psd` dependency, format registry |
| Server imaging core | sharp (libvips) as codec/resize/convert engine plus custom tile compositor and brush/adjustment maths in TypeScript | `sharp` dependency, server image engines |
| Brush engine | Custom TypeScript brush engine, deterministic dab stamping | painting core |
| Colour management | Custom binary ICC v2 matrix profiles, assign versus convert, proof/gamut; no LittleCMS binding | `packages/server/src/image-icc.ts` |
| RAW development | Non-destructive develop (source PNG + settings/masks on layer, re-render on edit); DNG/TIFF open via sharp, camera RAW via LibRaw `dcraw_emu` when installed | `packages/server/src/image-raw.ts`, `packages/server/src/image-decoders.ts` |
| Type rendering | HarfBuzz-measured type shared with the Vector engine, server-rendered PNG cache | type/shape layers |
| PDF/EPS/SVG | PDF rasterise via poppler (page/dpi/anti-alias/crop box), SVG rasterise via sharp; EPS refuses plainly without Ghostscript | import engine |
| AI compute | Deterministic classical-CV/procedural engines over sharp behind the `image.ai*` procedures, model registry with pinned versions, prompt guardrail/history, provenance hash chain and PNG content-credentials embed/verify | `packages/server/src/image-ai.ts` |
| Video/timeline | Server ffmpeg pipeline for animated GIF and MP4/WebM render, frame animation and video timeline | timeline engine |
| Scripting/plugins | Sandboxed JavaScript object model (no host access, declarative ops applied server-side), declarative plugin manifests with permission allowlist and lifecycle; no native/UXP code | scripting engine |

### Contract — formats

- The native document is the server document; PSD is the
  interchange format, not the storage format. Save to `.psd`
  serialises the layer tree; open parses into the model. The
  44-entry format registry states honest read/write/status per
  format (PSD/PSB/TIFF/PNG/JPEG/WebP/AVIF/HEIC/JXL/GIF/PDF/SVG/
  EPS/DCS/EXR/HDR/Cineon/JP2/RAW/BMP/TGA/ICO/PCX/PNM/SGI/IFF/
  WBMP/DICOM/FITS plus preset formats) with magic-byte detection.
  Real codecs cover BMP (24/32-bit), TGA (raw + RLE), PBM/PGM/
  PPM/PAM (binary + ASCII), ICO (PNG-embedded), WBMP, ACO/ASE
  swatches and `.cube` 3D LUTs; external decoders (HEIC/JXL/JPEG
  2000/EXR/RAW, server-side) preserve depth into the decoded
  intermediate.
- Export As, Save for Web, Generators, Quick Export and batch
  share one server export pipeline with per-format option schemas,
  ICC/metadata control and export policies (none, copyright,
  contact, all). Preset import/export uses versioned JSON preset
  files; Adobe-binary preset formats (`.abr`/`.grd`/`.pat`/
  `.tpl`/`.csh`) and `.atn` are status-only or Dockflow-container
  forms, stated per format in the registry.
- Generative layers import as raster plus mask plus prompt
  metadata and re-export as raster layers with provenance in XMP;
  Adobe's generative layer format is proprietary. Adobe Fonts
  activation is an Adobe service; Dockflow uses a server font
  library plus user fonts with missing-font substitution.

### Contract — verification

- Verification is catalogue-as-data with executable probes:
  tool inventory (73 tools, per-tool probe), blend/adjustment/
  export/panel/size matrices, and the per-area verification
  contracts [image-filter-verification.md](image-filter-verification.md)
  (§35), [image-raw-verification.md](image-raw-verification.md)
  (§36) and [image-detail-verification.md](image-detail-verification.md)
  (§41), alongside the selection, layers, colour, metadata,
  prepress, interactive and edge-state catalogues in the slice
  progress below. Probes run on deterministic reference images
  and report per-case pass/fail with evidence strings through
  `image.*` procedures and panel verification sections.
- `.dev/scripts/image-smoke.ts` exercises operations end to end;
  unit tests under `.dev/tests/unit/image-*.test.ts` cover the
  pure engines. Operation journal replay determinism, tile
  dedupe/purge, Tier-1 stroke reconcile (preview discarded, server
  tiles final) and the export matrix encode/decode are smoke
  checks. Compound parity boxes flip only when every clause
  verifies in the live client, with the verification named inline.

> **Status (2026-12-29): parity deferred.** Freeze until the TODO issues are zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. GitHub issues are canonical for sequencing. A box flips only when implemented + verified.

> **Parity = every box below checked + verified.** Not "mostly works", not
> "looks similar": each item is implemented, exercised end-to-end in the live
> client, and verified against Photoshop behaviour (including file round-trip
> where the item touches the document format).
>
> **Implementation works through this list top-down.** Do not cherry-pick
> later sections while earlier ones are unchecked, except where a later item
> is a hard prerequisite for an earlier one (note the dependency inline).
>
> **Update boxes as landed:** flip `- [ ]` to `- [x]` in the same change that
> lands + verifies the item, and note the verification method/date if it is
> not obvious (e.g. `— verified 2026-12-27 vs PSD fixture`).
>
> Contract: the Implemented requirements section above. Future
> remainder and sequencing: `.agents/plans/photoshop-editor.md`.
> Items naming Adobe
> cloud/AI services are parity targets served by Dockflow equivalents
> (server models/services), verified by behaviour, not by Adobe branding.

## Architecture (maintainer rule)

- **All processing is server-side; the client is frontend only.** No image
  computation, compositing of record, filtering, colour conversion, RAW
  development, AI inference, or file encode/decode runs in the browser
  beyond rendering server-produced tiles and capturing input.
- **Server owns the document**: tile store, layer stack, history, colour
  pipeline, and every operation in this list execute server-side
  (ADR-0017; latency tiers in the Implemented requirements contract above).
- **Client renders tiles + chrome, sends operations, receives tile diffs.**
  Interactive strokes/transforms use the plan's optimistic-preview tier and
  reconcile against the authoritative server result on ack.
- Corollaries: offline = queued operations replayed on reconnect; huge
  documents stream tiles at the needed zoom level; fonts, ICC profiles,
  brushes, presets, and models are server assets.

## Slice progress

- Slice r2340 (2026-12-29, PLAN 94+96): §2 canvas view engine as data (`plugins/image/functions/image-canvas.ts`: zoom 0.1%–12800% stops/scrubby/percent field + pixel-grid gate, fit/fill/print-size/bird's-eye, navigator view box, rotate-view snap, flick pan + overscroll clamp, guides + guide layouts, grid + snap to guides/grid/layers/bounds, extras/screen modes/checkerboard, canvas-size anchor/trim/reveal-all, status/tab readouts; panel wheel zoom clamps via engine) and compound-clause flip engine (`plugins/image/functions/image-compound-clauses.ts`: clause splitting with scope-note separation, missing-clause status, checklist audit, fail-closed flip) with positive unit tests. Honest scope: engines + panel zoom clamp only; live canvas surfaces (rulers/guides/grid rendering, navigator, rotate view, artboards, crop) not yet exercised in the client, so every compound box stays unchecked (749 open).

- Slice 38 (2026-12-28): filters verification §53 — 12-case catalogue as data (`plugins/image/functions/image-filters/` catalogue/filter-maths: blur kernels, motion/radial/surface, distort remaps, seeded noise/median/dust, pixelate, clouds/fibers/flare, sharpen/unsharp, stylize, custom 5x5/high-pass/morphology/offset/HSB, gallery coverage, smart-filter stack/mask/fade/last-filter, availability matrix), server engine (`packages/server/src/image-filters-verify.ts`: live availability report, composite preview, probes 12/12), panel Filters verification section, 5 new `image.*` auto-MCP (`filtersCatalogue/verifyFilters/filtersProbe/filtersReport/filtersPreview`); verified unit tests 10/10 new. Honest partials: lens/shape blur, displace/glass, reduce noise, facet/fragment/mezzotint, lighting/tree/flame, smart sharpen, extrude/oil paint, most gallery effects; compound boxes stay unchecked (748 open).

- Slice 31 (2026-12-27): layers & compositing verification §46 — 12-case catalogue as data (`plugins/image/functions/image-layers/` catalogue/blend-maths/stack: all 27 blend modes + behind/clear with PDF formulae, Porter-Duff partial alpha, opacity vs fill separation, deterministic dissolve, clipping chains, groups pass-through vs isolated, adjustment scoping, merge/flatten equivalence, blend-if split sliders, channel restrictions, knockout), server engine (`packages/server/src/image-layers.ts`: live document stack report, blend preview over real composite), verification probes per case — **12/12 pass**; panel Layers & compositing section (catalogue search, report, blend preview, verify evidence), 5 new `image.*` auto-MCP (`layersCatalogue/verifyLayers/layersProbe/layersReport/blendPreview`, 373 image tools); verified unit tests 8/8 new. Honest scope: blend-if/knockout/channel restrictions are engine-verified, live layer-model wiring is follow-up; compound boxes stay unchecked (664 open).

- Slice 38 (2026-12-28): export extras §1 — colour lookup tables baked from the visible adjustment stack (`.cube`/`.3dl`, size 2–64 adjustable, opacity-blended like the composite, mask/clip/blend caveats as warnings, `.look` proprietary-binary status-only, `.icc` via slice 29), Package/collect (linked files copied through the workspace guard, embedded smart sources written, deduped `Links/`, manifest txt+json, fonts report — families/styles/sizes/layers, font files not copied for licensing, unlicensed-stock + missing-link warnings), paths to Illustrator (PDF-compatible `.ai` + `.eps`, cubic segments); `plugins/image/functions/image-export-extras.ts` + `packages/server/src/image-export-extras.ts`, panel Export extras section (EN/CS/SK), 4 new `image.*` auto-MCP (`exportExtrasCatalogue/exportColourLookup/packageDocument/exportPaths`); verified unit tests 14/14 new + smoke block; compound boxes stay unchecked. Note: slices 32–37 (§47–§52) landed on dev without slice-progress entries (union merge); generators slice above also numbered 35.

- Slice 35 (2026-12-28): generators & asset export §1 — layer-name syntax parser/planner (`name.png`, `200% name.jpg`, `name.png8/24/32`, `name.jpg-80`, `folder/name.png`, comma multi-asset, invalid-name diagnostics, duplicate/collision detection, stale-asset report, never deletes user files), per-document enable + `<doc>-assets` default/custom workspace-guarded folder, auto-export on enable/run, declarative server-side pipeline hooks (Adobe binary generator plugins status-only), Export Layers to Files (prefix/format/trim/ICC/transparency), Export Artboards + Layer Comps to Files/PDF, Quick Export PNG/JPEG with remembered settings + location preference, Export As PNG/JPEG/GIF (SVG status-only, no vectoriser) scale 0.5x–4x + custom/suffix/per-layer/per-artboard, quality/transparency/matte/metadata policy (slice 28) + colour-space convert/embed profile (slice 29); `plugins/image/functions/image-generators.ts` + `packages/server/src/image-generators.ts`, panel Generators & export section (EN/CS/SK), 10 new `image.*` auto-MCP (`generatorCatalogue/generatorPlan/setGeneratorsEnabled/runGenerators/exportLayersToFiles/exportArtboards/exportLayerComps/quickExport/exportAs/generatorHooks`); verified unit tests + `.dev/scripts/image-smoke.ts` slice-35 checks. Compound boxes stay unchecked until every clause verifies in the live client.
- Slice 30 (2026-12-27): selection & masking verification §45 — 12-case catalogue as data (`plugins/image/functions/image-selection/` catalogue/mask-maths/refine: add/subtract/intersect/xor algebra over partial alpha, gaussian feather, expand/contract morphology, smooth majority filter, refine edge radius/smart-radius/contrast/shift-edge, decontaminate colours unmultiply, colour range sampled colours + fuzziness + localized clusters + skin-tone preset, focus area gradient-energy mask, channel calculations/Apply Image maths with scale/offset/invert/mask, alpha-channel save/load round-trip + coverage/bounds/centroid/histogram, marching-ants 50% marching-squares contour with dash phase, layer-mask density/feather + quick-mask overlay), server engine (`packages/server/src/image-selection.ts`: live document selection report with contour + skin-tone/focus readouts over the real composite, refine over the document's actual selection with mask PNG preview), verification probes per case — **12/12 pass**; panel Selection & masking section (catalogue search, report, refine controls + preview, verify evidence), 5 new `image.*` auto-MCP (`selectionCatalogue/verifySelection/selectionProbe/selectionReport/refineSelection`, 368 image tools); verified unit tests 7/7 new. Honest scope: refine edge is the classic radius/contrast/shift model, not learned matting; focus area is gradient energy, not depth; compound boxes stay unchecked (652 open).
- Slice 29 (2026-12-27): colour management & ICC verification §44 — binary ICC v2 matrix profiles, JPEG APP2/PNG iCCP embedding, assign vs convert, mismatch policy, proof presets, gamut statistics, 6 new `image.*` auto-MCP (363 image tools); compound boxes stay unchecked.

- Slice 14 (2026-12-27): accessibility, i18n & formats §25/§26 — per-account accessibility preferences (high contrast + AAA palette, UI/panel text scale, cursor size/precise, reduced motion system/on/off, focus-ring width, layer/tool announcements, colour-blind proof, EN/CS/SK locale, RTL mirroring plan), keyboard-operation catalogue (60+ localised commands) + focus region cycling, screen-reader document/layer descriptions with document+layer alt text editing and aria-live announcements, WCAG contrast checker, Intl locale number/date/byte formatting + CS/SK diacritics sample + localised rich tooltips with stated fallback, 44-entry format registry with honest read/write/status per format (PSD/PSB/TIFF/PNG/JPEG/WebP/AVIF/HEIC/JXL/GIF/PDF/SVG/EPS/DCS/EXR/HDR/Cineon/JP2/RAW/BMP/TGA/ICO/PCX/PNM/SGI/IFF/WBMP/DICOM/FITS + preset formats), magic-byte detection, real codecs for BMP (24/32-bit), TGA (raw+RLE), PBM/PGM/PPM/PAM (binary+ASCII), ICO (PNG-embedded), WBMP, ACO/ASE swatches (diacritics names) and .cube 3D LUTs (parse/serialise/generate/apply as layer), PSD/PSB fidelity report (30k limit guidance, per-feature preserved/partial/flattened/status), clipboard + drag-drop plans, copy-layer-to-document; `plugins/image/functions/image-access-formats.ts` + `packages/server/src/image-formats.ts`, panel Accessibility & formats section, 24 new `image.*` auto-MCP; verified unit tests 15/15 + `.dev/scripts/image-smoke.ts`. Honest scope: HEIC/JXL/EXR/HDR/PSB and Adobe-binary preset formats (.abr/.grd/.pat/.tpl/.csh) are status-only pending decoder/dependency decisions, clipboard PNG carries alpha without ICC, compound boxes stay unchecked until every clause verifies.
- Slice 15 (2026-12-27): core engine, menus & shortcuts §27/§28/§29 — tile model (256px tiles, dirty-rect tiles with per-tile checksums, tile render), mip pyramid + zoom level pick + mip render, PSB/PSD canvas limits, layer-bounds-beyond-canvas report, compositing order-of-operations spec, colour pipeline (8/16/32-bit precision paths, gamma-correct linear-light blending, ordered Bayer dithering on depth reduction), non-destructive stack audit, deterministic render checksum on versioned engine, operation journal + recovery to last consistent state, background export job queue (progress/cancel/result download, per-document isolation), complete menu command surface as data (File/Edit/Image/Layer/Type/Select/Filter/3D/View/Window/Help, 200+ items, available vs honest status entries, search, §22 hide/colour customisation), default shortcut set as data (tools/file-edit/layers/selections/view/painting/type/dialogs/nudge/function keys, rebindable + set validation, tool-group cycling, number-key opacity/flow, blend-mode cycling + Alt+Shift letters, macOS Cmd mapping, shell-conflict resolutions); `plugins/image/functions/image-engine.ts` + `packages/server/src/image-engine.ts`, panel Engine/menus/shortcuts section, 18 new `image.*` auto-MCP; verified unit tests 15/15 + `.dev/scripts/image-smoke.ts`. Honest scope: tiles/mips render from the server composite (client WebGPU tile cache remains), journal/jobs are in-memory per API process, 3D/Bridge/Digimarc/WIA menu entries are stated status equivalents, compound boxes stay unchecked until every clause verifies.
- Slice 16 (2026-12-27): options bar & dialogs §30/§31 — every tool's options bar as data (60+ tools: move auto-select/align/distribute, selection operations, crop ratio presets/W/H/resolution/straighten/overlay/shield, frame, eyedropper/sampler/ruler/note/count, healing/clone source/aligned/sample/diffusion, brush family preset/size/hardness/opacity/flow/smoothing/angle/symmetry/pressure toggles, erasers, gradient/bucket/blur/dodge, pen/shape/path-selection, type, hand/rotate/zoom, slice dimensions, 3D status), options persist per tool across documents/sessions (per-account `_tool-options.json`, non-default diff only), reset tool/all; behaviour maths (selection mask combine, crop rect, straighten angle, brush pressure dynamics, stroke smoothing, symmetry points, align/distribute, zoom fit/fill/100%/print-size, slice rect); dialog/workspace catalogue (50+ dialogs + Select-and-Mask/Content-Aware/Liquify/Vanishing-Point/Lens/Adaptive-Wide-Angle/Perspective-Warp/Puppet-Warp/Camera-Raw/Neural/Filter-Gallery/Blur-Gallery/Lighting/HDR/Photomerge/Sky workspaces, fields + preview + honest available/status), dialog session state machine (edit/dirty/reset/commit/cancel), Image Size live file-size estimate, Preset Manager (load/append/replace/reset/rename/delete per type, per-account `_presets.json`), missing fonts/links/profile-mismatch batch resolution plan; `plugins/image/functions/image-options.ts` + `packages/server/src/image-options.ts`, panel Options bar & dialogs section, 10 new `image.*` auto-MCP; verified unit tests + `.dev/scripts/image-smoke.ts`. Honest scope: options are the catalogue + persistence + behaviour engines — canvas tool wiring consumes them incrementally; plug-in manager is stated status (declarative/sandboxed plugins only); compound boxes stay unchecked until every clause verifies.

- Slice 17 (2026-12-27): presets & content libraries §32 — built-in preset sets for all 15 types as real engine payloads (brush sets general/dry-media/wet-media/special-effects/legacy with size/hardness/spacing/flow/texture/scatter, swatch libraries default/skin-tones/landscape/pastel/neon, gradient sets basics/sky-nature/metals with stops, procedural patterns, layer-style effect combinations, custom shapes as SVG paths, tool presets, action sets with steps, the seven §22 workspaces, contours, colour-lookup LUT grades, camera-raw develop settings, sky presets with sun/clouds, artboard/device sizes, new-document specs; 100+ items), user preset library with groups/folders (create/rename/delete, items fall back to Ungrouped), drag reorder + move-to-group, duplicate/rename/delete, load-set append/replace + reset-type (Preset Manager completion over the slice-16 manager), cross-type diacritics-folded search, thumbnail descriptors at small/medium/large/list sizes (colour chip / CSS gradient / SVG path / labelled tile), apply plans mapping each type to its engine action, versioned JSON preset-file export/import (Photoshop extension in filename, duplicate rename on append, replace swaps type; Adobe-binary .abr/.grd/.pat/.tpl/.csh status-only as §26), user presets persist per account (`_preset-content.json` beside image documents + localStorage mirror in panel; Postgres sync remains), procedural sample images (landscape/colour-chart/portrait/transparency/type-specimen with ľščťžýáíé/night-sky) rendered server-side via sharp into real documents, in-app tutorials with honest not-bundled file status; `plugins/image/functions/image-presets.ts` + `packages/server/src/image-presets.ts`, panel Presets & content libraries section, 8 new `image.*` auto-MCP; verified unit tests 12/12 + `.dev/scripts/image-smoke.ts`. Also fixed duplicate `shortcutConflicts` import in `packages/server/src/image.ts` (workspace vs engine) that Biome import reordering exposed. Compound boxes stay unchecked until every clause verifies.

- Slice 18 (2026-12-27): tool inventory verification §33 — all 73 tools inventoried as data (21 §33 groups, default shortcut, §30 options-bar link, backing image.* procedures, honest surface: 67 canvas / 4 section / 2 status for the 3D material tools whose workspace is the 3D Model panel), each with an executable deterministic probe (marquee/lasso/magnetic-edge masks, wand/quick/object flood, crop + perspective quad, slice grid/hit-test, frame cover-fit, eyedropper/sampler averaging, ruler measure, healing/clone/pattern/history dabs, brush falloff vs pencil hard edge, colour replacement, mixer blend, eraser/background/magic tolerance, gradient ramp, bucket flood, blur/sharpen/smudge, dodge/burn/sponge, pen add/delete/convert/curve/freeform-simplify, type + type-mask bboxes, path/direct selection, shape rasterisation rect/rounded/ellipse/polygon/line/star, hand/rotate/zoom transforms, fg/bg swap+default, quick-mask + screen-mode state); `verifyToolInventory` runs every probe and reports per-tool pass/fail with evidence + per-group counts; `plugins/image/functions/image-tools.ts`, panel Tool inventory & verification section (search + verify-all + evidence), 3 new `image.*` auto-MCP (`toolInventory/verifyTools/toolProbe`); verified unit tests 10/10 + `.dev/scripts/image-smoke.ts`. Honest scope: probes verify each tool's core behaviour maths on a fixture; full canvas-gesture parity per tool and the 3D material tools remain; compound boxes stay unchecked until every clause verifies.

- Slice 19 (2026-12-27): verification matrices §34 — blend modes vs independent reference formulas (30 verified incl. Behind/Clear/Dissolve seeded + 8/16/32-bit depth paths; pass-through/isolated group, knockout and Blend If stated status), 23 adjustment types with reference cases layer+destructive sharing one engine (9 implemented this slice: colour lookup, selective colour, shadows/highlights, HDR toning, desaturate, match colour, replace colour, equalize via CDF, variations), export matrix 18 formats × transparency/ICC/metadata/bit-depth (10 real encodes magic-byte verified; HEIC/JXL/EXR/HDR/PSB/EPS/PDF/SVG status rows), panel inventory 40 panels (open/close/dock/float/search/options/persistence, workspace persistence round-trip per panel), document-size tiers (1k photo, 8k layered, 30k PSB, 100+ layers, 50+ adjustments, 32-bit HDR, 16-bit CMYK proof) with tile/mip/backing maths + composite latency probe; matrix caught and fixed vivid/linear/pin-light scaling (2s−255), soft-light PDF formula (was Pegtop), Behind alpha (dst-over-src); `plugins/image/functions/image-verification.ts` + `packages/server/src/image-verification.ts`, panel Verification matrices section, 2 new `image.*` auto-MCP; verified unit tests 9/9 + matrices 113 pass/0 fail/12 status. Honest scope: ICC embedding, tile streaming without full-document transfer, and canvas brush latency on 8k remain; compound boxes stay unchecked until every clause verifies.
- Slice 20 (2026-12-27): filter-by-filter verification §35 — complete 115-filter catalogue as data (14 groups, defaults per filter; `plugins/image/functions/image-filter-catalogue.ts`), 68 gallery filters implemented server-side (`packages/server/src/image-filter-gallery.ts`: Blur Gallery lens/shape/field/iris/tilt-shift/path/spin variable-blur fields, displace/glass/ocean-ripple, colour halftone, fibers/flame/lighting-effects/picture-frame/tree render, extrude/oil-paint/tiles, HSB/HSL, full Artistic 15 / Brush Strokes 8 / Sketch 14 / Texture 6 families, workspace one-shot forms adaptive-wide-angle/camera-raw-filter/lens-correction/liquify/vanishing-point), all wired through the existing destructive + smart-filter + selection-mask path and the panel filter select; verification engine (`packages/server/src/image-filter-verification.ts`) runs every filter on a deterministic 96×72 reference image destructive + smart@50% (must attenuate) + left-half mask (right half byte-identical) + determinism + alpha — **115/115 pass**; panel Filter gallery & verification section (search, apply destructive/smart, verify-all evidence), 3 new `image.*` auto-MCP (`filterCatalogue/verifyFilters/filterProbe`, 306 image tools); verified unit tests 8/8 new + `.dev/scripts/image-smoke.ts` slice-20 checks (also fixed a pre-existing duplicate `catalogue` declaration breaking the smoke build). Honest scope: artistic/sketch/texture filters are deterministic approximations of Adobe's proprietary algorithms verified by behaviour, not pixel-identical output; compound boxes stay unchecked until every clause verifies.
- Slice 21 (2026-12-27): Camera Raw panel-by-panel verification §36 — 14-panel catalogue as data (Edit/Profile, Light, Colour, Effects, Curve, Colour Mixer, Colour Grading, Detail, Optics, Geometry, Calibration, Masking, Heal, Crop/Presets/Snapshots; 100+ controls mapped to RawSettings paths, honest status for camera-matching/creative profiles, lens-database breadth, filmstrip/sync; `plugins/image/functions/image-raw-panels.ts` + lens profiles + crop aspects + histogram drag regions), engine gaps closed (`packages/server/src/image-raw.ts`: point colour sampled-hue shifts, AI masks subject/sky/background/people/objects via slice-8 segmentation + depth-range estimated-depth mask, heal remove/heal/clone spots with opacity, red-eye spots, fractional crop + straighten/flip changing developed dimensions, lens-profile picker coefficients folding into distortion/vignette/CA, guided-upright line-angle correction, AI denoise + raw enhance detail passes), verification engine (`packages/server/src/image-raw-verification.ts`) develops a deterministic reference photo (sky/subject/skin/colour patches/noise/red-eye/fringe) per panel with directional evidence (saturation, luminance, R/B warmth, vignette corners, edge energy, defringe, mask alpha locality, spot refill, XMP/preset round-trip, histogram bins) — **14/14 pass**; panel Camera Raw panels & verification section (search, apply panel probe as new layer, verify-all evidence, layer histogram), 4 new `image.*` auto-MCP (`rawPanelCatalogue/verifyRawPanels/rawPanelProbe/rawHistogram`, 310 image tools); verified unit tests 11/11 new + `.dev/scripts/image-smoke.ts` slice-21 checks. Honest scope: AI/depth masks and AI denoise are deterministic classical engines (model quality remains the maintainer's dependency decision), depth is estimated not captured, compound boxes stay unchecked until every clause verifies.
- Slice 22 (2026-12-27): scripting / plugin API surface §37 — API catalogue as data (11 areas: application/document/layer/selection/channel/path/guides-artboards/history-comps/metadata/events/plugins/generator-droplet, 60+ members with honest status for native/UXP code, live asset generation, history restore, file access; `plugins/image/functions/image-scripting.ts`), expanded sandboxed object model (`packages/server/src/image-scripting.ts`: app documents/fonts/preferences/colours/executeAction/batch, document geometry/colour/layers/channels/paths/guides/artboards/history/comps/metadata/selection, layer bounds/kind/mask/smart-filter/text/shape/adjustment + setters, selection fill/stroke/clear/copy/cut/paste/save-load channel, alpha channels + guides/artboards/metadata persisted in the document; ops apply to a clone so failing .dev/scripts/plugins are crash-isolated), plugin manifest v2 (apiVersion 1.x gate, permission allowlist with kind requirements, legacy manifests normalise), lifecycle install/update/remove/enable/disable with version checks, permission-gated runPlugin; verification probes per area + sandbox-escape refusal — **12/12 pass**; panel Scripting & plugin API section (search, verify evidence, plugin lifecycle), 4 new `image.*` auto-MCP (`scriptApiCatalogue/verifyScriptApi/scriptApiProbe/pluginLifecycle`, 314 image tools); verified unit tests 9/9 new + `.dev/scripts/image-smoke.ts` slice-22 checks. Honest scope: plugins stay declarative/sandboxed (no native/UXP code), batch/generator run through batchProcess/runDroplet, compound boxes stay unchecked until every clause verifies.
- Slice 23 (2026-12-27): import workflows §38 — source catalogue as data (15 sources: OS drag-drop, Explorer/Browser panel, clipboard, URL, Place Embedded/Linked, load-into-stack, video frames, scanner/camera, PDF/EPS/SVG placement, Illustrator paste, screenshot paste; honest status for Explorer host-path reads, WIA/TWAIN, EPS; `plugins/image/functions/image-import.ts` drop classification with magic-byte wins, place transform fit/scale/anchor/rotation, rasterise plans, clipboard profile-assumption matrix, stack plan, Illustrator paste options, scanner status), server engine (`packages/server/src/image-import.ts`: place as smart object with untransformed source + `placed` provenance/linked hash, Replace Contents keeping transform, load files into stack, ffmpeg video frames to layers, SSRF-guarded URL import with credential refusal, clipboard paste with ask/assume/convert/discard profile policy, SVG rasterise at dpi, PDF rasterise via poppler page/dpi/anti-alias/crop-box, EPS refused plainly without Ghostscript), verification probes per workflow — **12/12 pass**; panel Import & place section (drop zone, place/linked/scale/dpi/page/anti-alias, stack, clipboard policy, URL, video frames, placed list + replace contents), 9 new `image.*` auto-MCP (`importCatalogue/verifyImport/importProbe/placeImage/replacePlacedContents/loadIntoStack/pasteClipboardImage/importImageFromUrl/videoFramesToLayers`, 323 image tools); verified unit tests 10/10 new + `.dev/scripts/image-smoke.ts` slice-23 checks. Honest scope: EPS/scanner status, linked refresh via Replace Contents (no host-file watch), Explorer host-path reads host-gated, compound boxes stay unchecked until every clause verifies.
- Slice 25 (2026-12-27): print & prepress verification §40 — 11-case catalogue as data (`plugins/image/functions/image-prepress.ts`: CMYK conversion with GCR + ink limit, rich-black recipes, ink analysis, overprint vs knockout, trap planning, halftone screens with classic angles/grey levels/moiré warnings + dot-shape thresholds calibrated so tone tracks coverage, marks geometry, spot-name sanitising, PDF/X validation rules), server engine (`packages/server/src/image-prepress.ts`: proof/separation/overprint previews from real pixels incl. spot plates from spot-named channels, screened halftone plates, raster edge trap spreading lighter into darker, press PDF with trim/bleed boxes + output intent + embedded ICC when supplied + crop/registration/colour-bar marks + spot-plate pages, PDF fact extraction incl. UTF-16 metadata + validation report), verification probes per case — **11/11 pass**; panel Print & prepress section (report thumbnails, halftone controls, trap preview, PDF/X export download + validation readout, verify evidence), 8 new `image.*` auto-MCP (`prepressCatalogue/verifyPrepress/prepressProbe/prepressReport/halftonePlate/trapPreview/exportPdfX/validatePdf`, 337 image tools); verified unit tests 12/12 new + `.dev/scripts/image-smoke.ts` slice-25 checks. Honest scope: device CMYK separation (not binary-ICC reseparation; supplied ICC embedded as intent), PDF/X-style output with built-in rule validation (full PDF/X-4 certification needs an external validator), raster trapping, compound boxes stay unchecked until every clause verifies.
- Slice 26 (2026-12-27): additional detail verification §41 — 20-case catalogue as data (`plugins/image/functions/image-detail/` catalogue/type-shapes/colour/layers-painting: justification word/letter/glyph spacing inside min/desired/max, paragraph optimal-fit vs single-line composer demerits, hyphenation zone/limits/capitalised rule, text-on-path arc-length/tangent/flip, live corner clamp + star ratio + dash normalisation, shape→SVG / shape+type+style→CSS / paste-SVG descriptor with pixel fallback, Colour Table sort hue/luminance/popularity + Adobe `.act` encode/decode, duotone ink curves + mono/duo/tri/quad presets as `.ado` JSON, ink setup save/load + dot-gain curves, 32-bit HDR log histogram + exposure mapping with negative/infinite handling, proof presets working-CMYK/legacy Mac/Windows/monitor/sRGB + Machado colour-blind matrices, assign-vs-convert per-mode profile policy with remembered exceptions, layer bounds/off-canvas/reveal-all/trim, gradient ordered-dither banding + layer-comp apply warnings, brush HUD geometry + mandala symmetry transforms, clone overlay transform, comment-pin transform + version compare, EN/CS/SK coverage + WCAG contrast + UI-scale clipping, operation-log replay hash determinism, LRU tile eviction under memory ceiling + scratch readout), server engine (`packages/server/src/image-detail.ts`: Colour Table extracted from real composite pixels, HDR luminance histogram, protan/deutan/tritan proof previews + duotone preview from real pixels, per-layer alpha bounds, `.act` export/import, shape export, paste-SVG report), verification probes per case — **20/20 pass**; panel Detail checks section (catalogue search, palette swatches with sort, histogram, proof thumbnails, proof-preset picker, `.act` download, verify evidence), 9 new `image.*` auto-MCP (`detailCatalogue/verifyDetail/detailProbe/detailReport/detailProofPreview/exportColourTable/importColourTable/shapeExport/parseSvgPaste`, 346 image tools); verified unit tests 19/19 new, Biome error-level clean on touched files, bun-build panel + server detail engine. Honest scope: variable/colour-font live glyph rendering, canvas drag handles, mixer wet paint, co-edit transport and screen-reader announcements are partial catalogue cases (rules verified, surfaces stay with their slices); `.ado` is JSON (Adobe binary undocumented), `.act` is the real byte format; compound boxes stay unchecked until every clause verifies.
- Slice 28 (2026-12-27): metadata & File Info verification §43 — 12-case catalogue as data (`plugins/image/functions/image-metadata/` catalogue/xmp/exif-iptc/containers-policy: normalised File Info record, XMP packet build/parse dc/xmp/xmpRights/photoshop/Iptc4xmpCore/tiff/exif with lang-alt + Seq/Bag + attribute forms, EXIF TIFF IFD0/ExifIFD/GPSIFD both byte orders with DMS→signed decimal, IPTC IIM record 2 + UTF-8 marker, JPEG APP1 embed/extract/strip preserving scan data, PNG iTXt/tEXt with CRC32, export policies none/copyright/contact/all, metadata templates, edit-log lines, hash-chained provenance manifest), server engine (`packages/server/src/image-metadata.ts`: File Info report from real document, policy-filtered JPEG/PNG composite export with embedded metadata + re-parse, JPEG/PNG/XMP sniffing), verification probes per case — **12/12 pass**; panel Metadata & File Info section (catalogue search, report, policy picker + export download, verify evidence), 6 new `image.*` auto-MCP (`metadataCatalogue/verifyMetadata/metadataProbe/metadataReport/exportWithMetadata/parseMetadata`, 357 image tools); verified unit tests 12/12 new, Biome error-level clean on touched files, bun-build panel + server. Honest scope: MakerNote/binary-ICC-in-EXIF/C2PA signing status-only (manifest is a local hash chain), PSD/TIFF metadata blocks stay with §26 codecs; compound boxes stay unchecked until every clause verifies.
- Slice 27 (2026-12-27): interactive surfaces & session verification §42 — 14-case catalogue as data (`plugins/image/functions/image-interactive/` catalogue/type-painting/collab-a11y-session: variable-font axis clamp + variation-settings + named-instance interpolation + eased preview keyframes, colour-glyph COLR layer palette resolution with 0xFFFF foreground fallback, mixer-brush reservoir load/clean with wet/mix/flow deposit + canvas pickup + depletion, content-aware sampling include/exclude weight mask + rotation/scale/mirror adaptation matrix, brush HUD drag geometry, co-edit presence selections/locks-with-expiry/follow detach-rejoin state machine, comment filters with counts, version restore appends, EN/CS/SK screen-reader announcements, keyboard-only task validation, dialog focus trap plan, autosave coalescing queue + background export progress, restart journal replay + capped backoff, centre-out progressive tile order), server engine (`packages/server/src/image-interactive.ts`: mixer stroke simulated over real composite pixels with preview, sampling-mask preview, announcement samples, solo presence snapshot), verification probes per case — **14/14 pass**; panel Interactive checks section (catalogue search, wet/mix/flow sliders + stroke preview, sampling mask, announcements, verify evidence), 5 new `image.*` auto-MCP (`interactiveCatalogue/verifyInteractive/interactiveProbe/interactiveReport/mixerStroke`, 351 image tools); verified unit tests 13/13 new, Biome error-level clean on new files, bun-build panel + server. Honest scope: live variable/colour glyph shaping stays with the type engine, presence transport with collaboration, live-region wiring with the accessibility programme; compound boxes stay unchecked (616 open).
- Slice 24 (2026-12-27): error, empty & edge states §39 — 23-case catalogue as data (open/recovery, resources, empty/locked, extremes, history, collaboration; every case states what the user sees + actionable choices; `plugins/image/functions/image-edge-states.ts` PSD header validation incl. composite RLE/raw length accounting for truncation diagnosis, document-health findings, locked/selection/filter/brush guards, history-edge decisions, disk/scratch-full + GPU-retry + offline-queue plans, conflict layer-diff with per-choice losses), server engine (`packages/server/src/image-edge-states.ts`: recover-open salvage ladder full → layers-without-composite → composite-without-layers → header-only stated, health report decoding real alpha coverage + CMYK ink, conflict plan over real documents), verification probes per case — **23/23 pass**; panel Error, empty & edge states section (catalogue search, document health, recover-open picker, verify evidence), 6 new `image.*` auto-MCP (`edgeCatalogue/verifyEdgeStates/edgeProbe/documentHealth/recoverOpen/conflictPlan`, 329 image tools); verified unit tests 9/9 new + `.dev/scripts/image-smoke.ts` slice-24 checks. Honest scope: disk-full/GPU/network-drop are decision plans verified against simulated kinds (no disk filled, no live socket drop), PSD salvage recovers what ag-psd reads, compound boxes stay unchecked until every clause verifies.
- Slice 13 (2026-12-27): collaboration, cloud & sharing §24 — cloud document record + role-enforced shared editing through existing `image.*` procedures (viewer read / commenter comment / editor edit / owner share+delete, owner-store document+history), invite to edit/view/comment (email, expiry, accept/decline/revoke, shared-with-me), share-for-review links (token shown once, SHA-256 hash stored, expiry/revoke/redeem; signed-in account redemption — no anonymous guest access), comment pins on canvas overlay (replies, @mentions, resolve/reopen/delete, unresolved counts, offline-queued comments), presence heartbeat (cursor/selection/layer, TTL) + exclusive expiring edit lock (no OT/CRDT live cursors), cloud version history (checksum snapshots, restore/delete), sync status + offline mode + coalescing offline op queue, shared libraries/presets + team workspace summary, document-font activation against the server font library, local procedural stock catalogue (12 royalty-free assets, watermarked preview/place until licensed, license re-renders clean; not Adobe Stock), web/mobile companion status; `plugins/image/functions/image-collaboration.ts` + `packages/server/src/image-collaboration.ts`, panel Collaboration & cloud section, 33 new `image.*` auto-MCP; verified unit tests 10/10 + `.dev/scripts/image-smoke.ts` multi-account end-to-end. Compound boxes stay unchecked until every clause verifies.

- Slice 12 (2026-12-27): Slice 12 landed (2026-12-27): workspace + preferences + performance §22/§23/§25 — seven built-in workspaces (Essentials/3D/Graphic and Web/Motion/Painting/Photography/Typography) over a 39-panel catalogue, custom workspace save/delete/reset, built-in panel-visibility overrides, lock/presentation/touch flags, menu customisation (hide + colour), shortcut sets with conflict detection + `.kys` export/import + summary, full preferences model (15 categories: general/interface/workspace/tools/history-cache/file-handling/performance/cursors/transparency-gamut/units-rulers/guides-grid-slices/plugins/type/3D/technology-previews; defaults, clamping, diff-from-defaults, per-category/all reset), performance readout (host memory budget, document/history working set, cache pyramid, scratch estimate, efficiency %, GPU/CPU status), units conversion + ruler ticks, transparency grid sizes, colour-blind proof simulation (protanopia/deuteranopia/tritanopia/achromatopsia), home screen (recent documents + tutorials); state persisted per account (`_workspace.json` beside image documents, excluded from document list); `plugins/image/functions/image-workspace.ts` pure logic + `packages/server/src/image-workspace.ts`, panel Workspace & preferences section, `image.workspace*/preferences*/performanceReadout/homeScreen/convertUnits/rulerTicks/simulateColourVision` auto-MCP; verified unit tests 8/8 + `.dev/scripts/image-smoke.ts`. Honest scope: Dockflow shell profiles/theme vars/keybindings remain the outer customisation layer; panel docking/floating and Adobe-binary `.kys` remain. Compound boxes stay unchecked until every clause verifies.

- Slice 11 (2026-12-27): automation §21 — action sets/actions/steps (enable, modal control, function key + colour, conditional then/else actions, stop with allow-continue, insert menu item/path, layer visibility/opacity/duplicate/rename steps), playback accelerated/step-by-step/pause, button mode, sample Default Actions library, `.atn` save/load (Dockflow container) + JSON import; batch + Image Processor (JPEG/PSD/TIFF/PNG/WebP, quality, resize-to-fit, sRGB, naming tokens `{name}/{serial}/{width}/{height}/{date}`, serial start, deduped names, per-file error log, action run per file); droplet presets runnable over document sets; sandboxed JavaScript scripting with document/layer object model (node:vm, no host access, declarative ops applied server-side) + script-events manager (event → action/script); declarative plugin architecture (filter/file-format/automation/panel manifests validated + executed, marketplace status); contact sheet (grid, labels), picture package (multi-size), PDF presentation. Panel Actions & automation section; `image.automationState/saveAutomation/playAction/exportActionSet/importActionSet/batchProcess/runDroplet/runScript/triggerScriptEvent/registerPlugin/runPlugin/contactSheet/picturePackage/pdfPresentation` auto-MCP. Verified unit tests 8/8 + `.dev/scripts/image-smoke.ts` (stop halts/confirmed flatten, conditional resize, processor 6 files incl. PSD signature, script sandbox escape refused, plugin filter, contact-sheet/package page, PDF). Honest scope: Adobe-binary `.atn` and native/UXP plugin code remain; batch folder source is document-id based. Compound boxes stay unchecked until every clause verifies.
- Slice 1 (2026-12-27): WebGPU tile renderer, layers/blend/opacity, brush/eraser, PSD open/save, PNG export. Verified `.dev/scripts/image-smoke.ts`.
- Slice 10 (2026-12-27): timeline + variables — frame animation (create/from layers, duplicate/delete/reorder/reverse, delay, tween, optimise, flatten to layers, work area, onion skins, preview/apply frame), video timeline (clips, import/replace/interpret footage, trim/split/lift/extract, keyframes hold/linear + navigation, audio volume/fades/mute), animated GIF (loop/delay/dither/disposal) + MP4/WebM render via ffmpeg (fps/size/range/alpha/audio mux), normal map + heightfield OBJ, variables visibility/text/pixel + data-set CSV import/validate/apply/export-files, cinemagraph plan. Panel Timeline & variables section; `image.timeline*/frame*/clip*/keyframe*/exportGif/exportVideo/*Variable/*DataSet*` auto-MCP. Verified unit tests + `.dev/scripts/image-smoke.ts` (GIF pages/delay, MP4 ftyp+probe, WebM, normal +Z, OBJ, data-set apply). Honest scope: footage motion compositing, full 3D workspace (3D Model panel), style/mask/filter keyframe rendering remain. Compound boxes stay unchecked until every clause verifies.
- Slice 9 (2026-12-27): analysis + measurement + history — labelled history states with click-to-revert jump, history options (states cap, auto first snapshot, snapshot on save, non-linear branch, visibility-undoable flag), purge, snapshots (full/merged/layer, rename/delete/restore, new document from snapshot), history + art-history brush from snapshot source, edit log; measurement scale calibration (custom px->logical + resolution default), distance/angle/polygon/selection measurement (area/perimeter/centroid/bounds/mean colour) recorded to a measurement log with CSV export, colour samplers (10, size-averaged RGB/hex/CMYK/Lab/HSB readouts), count groups (marks, rename/recolour, summary), full stack-mode set (variance/skewness/kurtosis/entropy added), DICOM window/level + FITS asinh/log/sqrt/histogram-equalize display transforms as layers. Panel History & analysis section; `image.history*/snapshot*/measure*/sampler*/count*/windowLevel` auto-MCP. Verified unit tests + `.dev/scripts/image-smoke.ts`. Honest scope: DICOM/FITS are display transforms over the 8-bit backing store, not 16-bit file decode; history states are full document records (cap 200). Compound boxes stay unchecked until every clause verifies.
- Slice 8 (2026-12-27): AI — server segmentation (subject/sky/background/people/landscape/object-point, mask selections as raw-alpha selection kind), remove background (subject mask on layer), sky replacement (5 presets + custom sky, foreground lighting, mask on output layer), 14 neural-filter equivalents (skin smoothing, JPEG artifacts, denoise, enhance detail, colourize, depth blur, harmonization, landscape mixer seasons, style transfer, makeup transfer, smart portrait, depth haze, colour transfer, photo restoration; output current/new layer/mask), generative fill/remove (prompt-seeded procedural synthesis, palette by prompt keywords, reference-layer colour match, 3-6 variations on a generative layer with thumbnails/rating/select, selection feather blend), generative expand (canvas growth, all layers padded, border synthesis), upscale 2-4x Lanczos + detail enhance (all layers scaled), model registry with pinned versions, prompt guardrail + prompt history, provenance hash chain + content-credentials manifest embedded as PNG iTXt with extract/verify. Panel AI section; `image.ai*` auto-MCP. Verified `.dev/scripts/image-smoke.ts` (sky/people/object segmentation, mask selection, remove-bg, sky layer, 6 neural filters, generative determinism/variations, guardrail, provenance + credentials round-trip, expand, upscale, MCP projection). Honest scope: engines are deterministic classical-CV/procedural on the existing sharp stack, no new dependencies; hosted/local-ONNX model quality (Firefly-class generative, true subject matting, face-aware portrait) remains the maintainer's dependency decision behind the same procedures. Compound boxes stay unchecked until every clause verifies.
- Slice 7 (2026-12-27): Camera Raw + HDR + panorama — non-destructive develop stored as source PNG + settings/masks on the layer (re-render from source on every edit): profiles + amount, white-balance presets/Kelvin/tint, full Light panel, texture/clarity/dehaze, parametric + point curves per channel, colour mixer (8 ranges), colour grading wheels, detail sharpen/NR, optics CA/defringe/lens distortion/vignette correction, geometry warp, grain/vignette effects, calibration, local masks (linear/radial/brush/colour-range/luminance-range, add/subtract/intersect), presets (8 built-in + user) + snapshots, XMP sidecar round-trip, clipping stats, DNG/TIFF RAW open (proprietary demosaicing pending decoder decision); Merge to HDR (align/deghost/radiance/toning), Photomerge (6 layouts, overlap align, feather blend, vignette removal, content-aware fill), focus stacking, stack statistics. Panel Camera Raw & Merge section; `image.rawDevelop/rawReset/rawClipping/rawPresets/rawSavePreset/rawSnapshot/rawApplySnapshot/rawExportXmp/rawImportXmp/importRaw/mergeHdr/photomerge/focusStack/stackStatistics` auto-MCP. Verified `.dev/scripts/image-smoke.ts` (non-destructive re-develop, WB, mono, curve, mixer, grading, radial mask locality, grain determinism, clipping, XMP, HDR, panorama width/collage, focus stack, median, MCP projection). Remaining slice-7 plan items: AI subject/sky/people masks, lens-profile database, guided upright, heal/crop/red-eye inside RAW, filmstrip/sync, true 32-bit float pipeline, proprietary RAW decode. Compound boxes stay unchecked until every clause verifies.
- Slice 6 (2026-12-27): type + shapes + paths + frames — type layers (point/paragraph with HarfBuzz-measured wrap + overflow, font family/size/bold/italic/align incl. justify, line height, letter spacing, underline/strikethrough, caps none/all/small/title, vertical type, warp arc/arch via textPath + bulge/flag/wave/fish/rise/squeeze/twist transforms, OpenType feature tags), shape layers (rect/rounded-rect/ellipse/polygon/star/line/custom bezier path, solid/gradient/no fill, stroke width/dash/align inside-centre-outside, rotation), frame layers (rect/ellipse/rounded placeholder, placed image cover/contain/fill + offset/scale clipped to frame), saved work paths (bezier points+handles, stroke/fill to layer, path→selection, selection→path with ellipse bezier approximation), font list + glyph browser (shared Vector HarfBuzz engine). Parameters stored on the layer with a server-rendered PNG cache, so masks/styles/clipping/smart filters compose unchanged; rasterize drops parameters. Panel Type & Shapes section + layer-kind badges; `image.addTextLayer/updateText/addShapeLayer/updateShape/addFrameLayer/updateFrame/fonts/glyphs/savePath/deletePath/strokePath/pathToSelection/selectionToPath` auto-MCP. Verified `.dev/scripts/image-smoke.ts` (shaped measure, wrap, type/shape/frame/path rendering, MCP projection). Remaining slice-6 plan items: type on a path / in a shape, character+paragraph styles, variable-font axes UI, custom-shape library, path boolean ops, pen-tool canvas editing. Compound boxes stay unchecked until every clause verifies.
- Slice 5 (2026-12-27): colour + print — colour modes RGB/grayscale/CMYK (GCR + total ink limit)/Lab/indexed (median-cut adaptive palette, diffusion/pattern dither, matte)/duotone (inks + gamma curves)/bitmap (threshold/diffusion/pattern/halftone)/multichannel with forced flatten where Photoshop forces it; bit-depth field; working-space assign vs convert (sRGB/Adobe RGB/ProPhoto/Display P3 via primaries/Bradford XYZ matrices, perceptual/relative/saturation/absolute intents); CMYK soft proof with gamut warning, paper/black-ink simulation, ink stats; histogram (R/G/B/luminance, mean/median/σ/clipping); CMYK separations + coverage/over-limit; Save for Web (jpeg/indexed-png/gif/webp, resize, matte, convert-to-sRGB, byte size); print PDF (resolution-sized, crop + registration marks, output-intent metadata); recorded actions (adjust/filter/resize/convert-mode/convert-profile/flatten steps) + batch export (name template + serial). Panel Colour & Print section; `image.convertMode/assignProfile/convertProfile/setProof/proofPreview/histogram/separations/saveForWeb/exportPdf/runAction/batchExport` auto-MCP. Verified `.dev/scripts/image-smoke.ts`. Remaining slice-5 plan items: binary ICC profiles + CMYK ICC separation, true 16/32-bit pixel pipeline, spot channels, PDF/X validation, generators, droplet/image-processor UI. Compound boxes stay unchecked until every clause verifies.
- Slice 4 (2026-12-27): retouch + filters — clone/heal/spot-heal, blur/sharpen/smudge, dodge/burn (range), sponge, red-eye, liquify forward/twirl/pucker/bloat strokes; patch (offset + healing colour match, transparent mode) and diffusion content-aware fill (current/new layer); 45 classic filters server-side (blur family incl. motion/radial/surface/smart, sharpen family, noise family, pixelate family, distort family, stylize, render clouds/flare, other incl. custom 5×5/high-pass/maximum/minimum/offset), all selection-aware and seeded-deterministic; smart filters (non-destructive stack in compositor, enable/opacity/reorder/delete/clear, convert-on-apply). Panel tools + Retouch & Filters section; `image.applyFilter/updateSmartFilter/deleteSmartFilter/moveSmartFilter/clearSmartFilters/retouchStroke/contentAwareFill/patch` auto-MCP. Verified `.dev/scripts/image-smoke.ts`. Remaining slice-4 plan items: filter gallery workspace, blur gallery pins, select-and-mask/colour-range/focus-area, content-aware move, liquify workspace (freeze/thaw, face-aware), lens blur/vanishing point.
- Slice 3 (2026-12-27): non-destructive stack — adjustment layers (brightness/contrast, levels, curves, exposure, vibrance, hue/saturation, colour balance, black & white, photo filter, channel mixer, invert, posterize, threshold, gradient map; mask auto-created, from selection when active), solid/gradient fill layers, clipping masks, all 27 blend modes in server compositor, fill opacity (excludes styles), layer styles (drop/inner shadow, outer/inner glow, stroke outside/inside/centre, colour/gradient overlay, satin, bevel), free-transform layer (translate/scale/rotate/flip), smart object convert, rasterize (bakes adjustment/fill/styles), stamp visible, layer comps (create/apply/delete visibility+opacity), server composite preview in panel. Verified `.dev/scripts/image-smoke.ts`. Remaining slice-3 plan items: groups, smart filters, warp/puppet, artboards, linked smart objects.
- Slice 2 (2026-12-27): selections (rect/ellipse/lasso, feather, invert), layer masks, gradient/fill, eyedropper, fg/bg + swatches, undo/redo history, duplicate/merge/flatten, crop/resize/rotate/flip/trim, basic adjustments, multi-format export (PNG/JPEG/WebP/TIFF/GIF/AVIF, quality/scale), new-doc presets/background/resolution, zoom/pan. Verified `.dev/scripts/image-smoke.ts`. Boxes below are compound Photoshop behaviours and flip only when every clause verifies.

## 1. File / Backstage

- [ ] New document dialog: presets (photo, print, web, mobile, film/video, art & illustration)
- [ ] New: custom width/height (px, in, cm, mm, pt, pica, %), resolution ppi, orientation
- [ ] New: colour mode (RGB/CMYK/Lab/grayscale/bitmap) + bit depth (8/16/32) at creation
- [ ] New: background contents (white, black, background colour, transparent)
- [ ] New: artboards toggle + count at creation; advanced colour profile + pixel aspect ratio
- [ ] New from clipboard size detection; recent/custom preset save, delete, search
- [ ] Open: PSD, PSB (large document >30,000 px / >2 GB semantics)
- [ ] Open: PNG, JPEG, WebP, TIFF, GIF, BMP, TGA, ICO, PCX, PBM/PGM/PPM, SGI, IFF, Cineon, OpenEXR, Radiance HDR, JPEG 2000, JPEG XL, AVIF, HEIC/HEIF — PLAN 27 evidence: EXR (32-bit float, chromaticities to linear sRGB), JXL (16-bit), HEIC/HEIF (gain-map compose) open at full depth fail-closed; Radiance HDR (RGBE/XYZE, orientations, PRIMARIES/EXPOSURE) opens as a 32-bit float master; PCX/SGI/IFF/Cineon/DPX open through built-in readers and JPEG 2000 (JP2/JPX/J2K, CMYK/sYCC/authored-ICC colour converted in Dockflow) opens via ffmpeg to a 16-bit master; remains: JPM compound containers and JPX compositing layers
- [ ] Open: camera RAW (DNG, CR2/CR3, NEF, ARW, ORF, RW2, RAF, PEF, SRW, etc.) via Camera Raw (§16)
- [ ] Open: PDF (page select, crop box, resolution, mode, anti-alias, suppress warnings)
- [ ] Open: SVG / EPS / AI as rasterised smart object with size dialog
- [ ] Open: DICOM, FITS/scientific formats status documented in-app
- [ ] Open recent files list (thumbnails, pin, remove, clear, search)
- [ ] Open as Smart Object; Place Embedded; Place Linked (§5)
- [ ] Open multiple files into one document (load files into stack, auto-align option)
- [ ] Open in tabs vs floating windows preference; drag file onto canvas = place
- [ ] Save (PSD default, in place); Save As with format picker + options per format
- [ ] Save a Copy; Save with maximise-compatibility composite toggle
- [ ] PSD save options: layer compression, alpha channels, spot colours, annotations, colour profile embed
- [ ] PSB save for large documents; auto-switch prompt at PSD limits
- [ ] Export As: PNG/JPEG/GIF/SVG formats, scale 0.5x–4x + custom, suffix, per-artboard/per-layer export — slice 35 scope (see Slice progress; compound box stays unchecked)
- [ ] Export As: quality, transparency, matte, metadata (none/copyright/contact/all), colour space convert + embed profile — slice 35 scope (see Slice progress; compound box stays unchecked)
- [ ] Quick Export as PNG/JPEG with remembered settings; export location preference — slice 35 scope (see Slice progress; compound box stays unchecked)
- [ ] Save for Web (Legacy): 2-up/4-up compare, GIF/PNG-8/PNG-24/JPEG/WBMP, palette, dither, lossy, transparency, matte, interlace/progressive, slice selection, preview in browser, image size + percent, metadata, colour reduction algorithms (perceptual/selective/adaptive/restrictive/custom), web snap, clip to artboard
- [ ] Export Layers to Files (prefix, format, trim, ICC, transparency) — slice 35 scope (see Slice progress; compound box stays unchecked)
- [ ] Export Artboards to Files / to PDF; Layer Comps to Files / to PDF (§5) — slice 35 scope (see Slice progress; compound box stays unchecked)
- [ ] Export colour lookup tables (.cube/.3dl/.look/.icc) from adjustment stack — slice 38 scope (.cube/.3dl baked; .look status-only, .icc slice 29; compound box stays unchecked)
- [ ] Export paths to Illustrator (.ai); export video (§20); export 3D layer status (§20) — slice 38 scope for paths (.ai PDF-compatible + .eps; compound box stays unchecked)
- [ ] Image Assets / Generators: layer-name syntax (`name.png`, `200% name.jpg`, `name.png8`, quality `name.jpg-80`, subfolder `folder/name.png`) auto-export on change, default folder `<doc>-assets`, enable/disable per document — slice 35 scope (see Slice progress; compound box stays unchecked)
- [ ] Generator plugins API equivalent (server-side asset pipeline hooks) — slice 35 scope (see Slice progress; compound box stays unchecked)
- [ ] Package / collect linked assets + fonts report — slice 38 scope (compound box stays unchecked)
- [ ] File Info dialog: basic, IPTC, EXIF/camera data, GPS, origin, advanced XMP, raw data
- [ ] Metadata: edit title/author/description/keywords/copyright status/URL; XMP sidecar for RAW
- [ ] Automate: Batch (§21), Droplet equivalent, PDF Presentation, Contact Sheet II, Picture Package, Photomerge, Merge to HDR Pro, Lens Correction batch, Fit Image, Crop and Straighten Photos, Conditional Mode Change
- [ ] Scripts menu (§21); Browse (Bridge equivalent: server asset browser)
- [ ] Print: printer, copies, layout (position/scale, scale to fit, bounding box), colour management (printer vs app manages, profile, rendering intent, black point), proof setup in print, marks (crop, registration, bleed, labels, colour bars), functions (emulsion, negative, interpolation), output options (background, border, bleed, screen, transfer, postscript colour), hard proofing, print one copy, print settings persistence per document
- [ ] Revert to saved; Close / Close All with unsaved prompts; Quit equivalent
- [ ] Auto-recovery: background save interval, crash recovery restore, recovery folder management
- [ ] Version history: cloud/server versions list, preview, restore, name versions
- [ ] Share: invite link with view/comment/edit, share for review with comment pins
- [ ] Preferences dialog (§24); keyboard shortcuts + menus customisation entry points (§24)
- [ ] Colour Settings entry (§14); Assign/Convert profile entry (§14)
- [ ] Purge: undo, clipboard, histories, video cache, all — with memory readout

## 2. Canvas, View & Navigation

- [ ] Zoom tool: click zoom in, Alt-click out, drag scrubby zoom, resize windows to fit toggle, zoom all windows, animated zoom
- [ ] Zoom levels 0.1%–12800% with pixel grid above 500%, smooth resampling preview vs pixel-accurate
- [ ] Actual Pixels (100%), Fit on Screen, Fill Screen, Print Size zoom commands
- [ ] Zoom percentage field in status bar + options bar; Ctrl+0 / Ctrl+1 / Ctrl+±
- [ ] Hand tool pan; spacebar temporary hand; flick panning; overscroll toggle
- [ ] Rotate View tool: arbitrary canvas rotation, angle field, reset view, rotation HUD/compass
- [ ] Navigator panel: thumbnail, view box drag/resize, zoom slider, colour of view box
- [ ] Bird's-eye view (hold H + drag) zoom-out overview
- [ ] Rulers: horizontal/vertical, units (px/in/cm/mm/pt/pica/%), origin drag + reset, ruler marks for selection/transform
- [ ] Guides: new guide dialog (orientation, position), drag from ruler, move/delete/clear, lock guides, guide colour/style, smart guides (align to edges/centres/spacing), guide layouts (columns/rows/gutter/margins presets, save/load), new guides from shape/layer, percentage guides
- [ ] Grid: show, style (lines/dashed/dots), colour, gridline every N subdivisions, snap to grid
- [ ] Snap: to guides, grid, layers, document bounds; snap distance; disable with Ctrl during drag
- [ ] Show extras toggles: selection edges, target path, grid, guides, count, slices, annotations, layer edges, smart guides, 3D extras, UV overlays
- [ ] Screen modes: standard, full screen with menu bar, full screen; Tab hides panels, Shift+Tab hides side panels
- [ ] Canvas background colour (grey shades/custom), transparency checkerboard size/colour customisation
- [ ] Multiple documents: tabs with thumbnails, tile/cascade/float all, match zoom/location/rotation across documents, arrange 2-up/3-up/etc.
- [ ] New Window for same document (independent zoom/view, live sync)
- [ ] Artboards: create, duplicate, rename, resize drag handles, reorder, background colour per artboard, artboard from layer/group, convert artboard to group, export ranges, artboard-aware crop/move, duplicate contents across artboards, artboard presets (device sizes)
- [ ] Canvas Size dialog: dimensions, relative, anchor 9-point, extension colour
- [ ] Image Size dialog: dimensions px/%/physical, resolution, resample methods (automatic, preserve details 2.0, bicubic smoother/sharper, bilinear, nearest neighbour), constrain proportions, scale styles, fit-to presets
- [ ] Image rotation: 180°, 90° CW/CCW, arbitrary angle, flip canvas horizontal/vertical
- [ ] Crop tool: free/ratio/W×H×resolution presets, straighten angle + auto-straighten, content-aware fill crop, delete vs hide cropped pixels, crop shield colour/opacity, overlay guides (rule of thirds, grid, diagonal, triangle, golden ratio/spiral), perspective crop tool
- [ ] Trim command (transparent pixels / top-left / bottom-right colour, per-edge)
- [ ] Reveal All (expand canvas to layer bounds)
- [ ] Status bar: document sizes (flat/layered), dimensions, resolution, colour profile, scratch sizes, efficiency, timing, current tool, 32-bit exposure, zoom, save progress
- [ ] Document tab indicators: modified asterisk, colour mode/depth, artboard count, cloud state
- [ ] Proof colours view toggle, gamut warning overlay (§14)
- [ ] Touch gestures: pinch zoom, two-finger rotate/pan (Tauri/touch devices)

## 3. Tools & Options Bar (general)

- [ ] Single/double column toolbar, tool groups with flyout, long-press/right-click group menu, customise toolbar (add/remove/reorder tools, restore defaults)
- [ ] Every tool has options-bar controls matching Photoshop (per-tool items in §§6–13)
- [ ] Tool presets per tool: save/load/delete, preset picker with current-tool-only filter
- [ ] Reset tool / reset all tools; tool preset migration import/export (.tpl)
- [ ] Foreground/background colour swatches: click opens picker, X swap, D default black/white, Alt-click background
- [ ] Quick Mask mode toggle (§6); screen-mode buttons in toolbar
- [ ] Tool keyboard shortcuts single-key with Shift-cycle through group (customisable, §24)
- [ ] Cursor styles: precise crosshair, brush-size circle, full-size brush tip, show crosshair in brush tip, other-tool cursors (standard/precise)
- [ ] Caps Lock precise cursor toggle; brush preview colour
- [ ] HUD colour picker (Alt+Shift+right-click drag): hue strip/wheel variants
- [ ] Spring-loaded tools (hold key temporarily, release returns)
- [ ] Options bar contextual per tool; dock/undock options bar equivalent in titlebar contribution

## 4. Layers — Core

- [ ] Layers panel: thumbnails (size options, clip to layer/document bounds), layer name edit, visibility eye, lock icons, filter/search layers (kind, name, effect, mode, attribute, colour), layer count
- [ ] New layer, new layer from copy/cut (Ctrl+J / Ctrl+Shift+J), new empty layer via panel, Alt-click new-layer options dialog
- [ ] Duplicate layer (in document / to other document / new document), delete layer(s), delete hidden layers
- [ ] Layer via copy/cut with selection; layer from background; background from layer
- [ ] Groups (folders): create, nest unlimited, pass-through vs isolated blending, group opacity/fill/masks/styles, collapse/expand, group from layers, ungroup, group colour label
- [ ] Layer colour labels (red/orange/yellow/green/blue/violet/grey/none), multi-select labelling
- [ ] Multi-select layers (Shift/Ctrl click, select similar, select all, invert selection), linked layers (link/unlink, move/transform together)
- [ ] Arrange: bring to front/forward, send backward/to back, reverse order, drag reorder incl. into/out of groups
- [ ] Align layers: top/centre/bottom/left/middle/right (to selection, canvas, artboard), auto-align layers (auto/perspective/cylindrical/spherical/collage/reposition, vignette removal, geometric distortion)
- [ ] Distribute layers horizontal/vertical by centres/edges/spacing
- [ ] Merge down, merge visible, merge group, flatten image, stamp visible (Ctrl+Shift+Alt+E), merge to new layer variants
- [ ] Rasterize: layer, type, shape, smart object, video, 3D, layer style, fill content, vector mask, all layers
- [ ] Convert to Smart Object; edit contents; replace contents; export contents; relink; update modified linked; package linked; smart object via copy (independent) vs duplicate (shared); stack modes (mean/median/etc., §18); convert to layers
- [ ] Embedded vs linked smart objects with link status badges, missing-link resolution
- [ ] Adjustment layers (§14) and fill layers: solid colour, gradient, pattern — with mask auto-creation
- [ ] Type layers (§12), shape layers (§13), frame tool placeholder layers (rectangle/ellipse frame, image inside, frame stroke/fill)
- [ ] Video layers/groups (§20), 3D layers (§20) status
- [ ] Layer masks: add (reveal all/hide all/from selection), delete, apply, disable/enable, invert, refine (§6), mask density/feather in Properties, mask from transparency, mask linked/unlinked to layer, Alt-click mask view, Shift-click disable
- [ ] Vector masks: add from path, edit with pen/shape tools, density/feather, rasterize
- [ ] Clipping masks: create/release (Alt-click boundary, Ctrl+Alt+G), base layer controls group blending, clipped adjustment/fill layers
- [ ] Blend modes (all): Normal, Dissolve, Darken, Multiply, Colour Burn, Linear Burn, Darker Colour, Lighten, Screen, Colour Dodge, Linear Dodge (Add), Lighter Colour, Overlay, Soft Light, Hard Light, Vivid Light, Linear Light, Pin Light, Hard Mix, Difference, Exclusion, Subtract, Divide, Hue, Saturation, Colour, Luminosity — for layers, groups, painting, fills, effects
- [ ] Opacity vs Fill opacity semantics (fill excludes layer styles); number-key opacity, Shift+number fill
- [ ] Lock: transparent pixels, image pixels, position, nested/artboard, all; lock group variants
- [ ] Blending Options dialog: general blending, advanced blending (fill opacity, channels R/G/B/CMYK toggles, knockout none/shallow/deep, blend interior effects, blend clipped layers, transparency shapes layer, layer mask hides effects, vector mask hides effects), Blend If sliders (This Layer / Underlying Layer per channel, split sliders Alt-drag)
- [ ] Layer comps: create from visibility/position/appearance, apply, update, delete, duplicate, comp options (which attributes captured), comps to files/PDF, warning on partial apply
- [ ] Layer search/filter persistence; panel options (thumbnail size, expand new effects, add copy suffix, etc.)
- [ ] Copy/paste layer styles; scale effects; global light angle/altitude for effects
- [ ] New layer effects default; hide all effects toggle; expand/collapse effects in panel
- [ ] Properties panel per layer kind (mask density/feather, smart object transform, adjustment controls, artboard settings, frame settings)
- [ ] Layer name search + rename batch (find/replace in names)
- [ ] Count tool + count groups; Note tool annotations; slice tool + slices panel (§1 export)
- [ ] Eyedropper sampling into layer naming/colour label workflows where Photoshop does

## 5. Layer Styles / Effects

- [ ] Layer Style dialog with live preview, preview toggle, new-style save, style presets gallery
- [ ] Bevel & Emboss: styles (inner/outer/emboss/pillow/stroke), technique (smooth/chisel hard/soft), depth, direction, size, soften, angle/altitude, gloss contour, highlight/shadow mode+opacity, contour sub-effect, texture sub-effect (pattern, scale, depth, invert, link)
- [ ] Stroke: size, position (outside/inside/centre), blend mode, opacity, fill type colour/gradient/pattern, overprint
- [ ] Inner Shadow: blend, opacity, angle/use global light, distance, choke, size, contour, noise
- [ ] Inner Glow: blend, opacity, noise, colour/gradient, technique softer/precise, source centre/edge, choke, size, contour, range, jitter
- [ ] Satin: blend, opacity, angle, distance, size, contour, invert
- [ ] Colour Overlay: blend, opacity, colour
- [ ] Gradient Overlay: blend, opacity, gradient, style (linear/radial/angle/reflected/diamond), align with layer, angle, scale, reverse, dither, offset
- [ ] Pattern Overlay: blend, opacity, pattern, scale, link with layer, snap to origin
- [ ] Outer Glow: blend, opacity, noise, colour/gradient, technique, spread, size, contour, range, jitter
- [ ] Drop Shadow: blend, opacity, angle/global light, distance, spread, size, contour, noise, layer knocks out drop shadow
- [ ] Multiple instances of stroke/inner shadow/inner glow/colour overlay/gradient overlay/drop shadow (+)
- [ ] Styles panel: preset thumbnails, apply, append/replace/load/save .asl, preset manager integration
- [ ] Contour editor (custom curves, presets, save/load .shc); gradient editor (§8); pattern picker
- [ ] Create layers from effects (explode style to raster layers)
- [ ] Effect visibility per-effect eye; copy/paste/clear layer style commands

## 6. Selections, Channels & Paths

- [ ] Rectangular marquee: normal/fixed ratio/fixed size, feather, anti-alias, add/subtract/intersect, from centre (Alt), square (Shift), move selection while drawing (space)
- [ ] Elliptical marquee (same modifiers); Single Row / Single Column marquee
- [ ] Lasso: freehand, polygonal (click points, Alt toggle), magnetic (width, contrast, frequency, pen pressure)
- [ ] Object Selection tool: rectangle/lasso mode, object finder hover highlighting, sample all layers, enhance edge, subtract object
- [ ] Quick Selection: brush size/hardness/spacing, sample all layers, enhance edge, auto-enhance, add/subtract
- [ ] Magic Wand: tolerance, anti-alias, contiguous, sample all layers, sample size
- [ ] Select Subject (AI, server model), Select Sky, Select Background, Select People (person parts), Select Landscape features
- [ ] Colour Range: sampled colours (eyedropper add/subtract, fuzziness), preset ranges (reds/yellows/…/highlights/midtones/shadows/out of gamut), skin tones + detect faces, localised colour clusters, selection preview modes, invert
- [ ] Focus Area: in-focus range, image noise level, soften edge, output options
- [ ] Select and Mask workspace: view modes (onion skin, marching ants, overlay, on black/white, black & white, on layers), opacity, edge detection radius + smart radius, global refinements (smooth, feather, contrast, shift edge), refine edge brush, brush tool add/subtract, decontaminate colours amount, output to selection/layer mask/new layer/new layer with mask/new document, remember settings
- [ ] Refine Hair, refine edge brush auto behaviours
- [ ] Modify selection: border, smooth, expand, contract, feather (dialogs, px amounts)
- [ ] Grow, Similar commands; transform selection (scale/rotate/skew/distort/perspective/warp handles)
- [ ] Select All, Deselect, Reselect, Inverse; load selection from channel/layer transparency/mask; save selection to channel; selection arithmetic (add/subtract/intersect with channel/layer)
- [ ] Quick Mask: paint selection, mask colour/opacity options, selection ↔ mask conversion, channel indicator
- [ ] Channels panel: composite + per-channel view/edit, channel thumbnails, split channels to documents, merge channels (mode/count), duplicate/delete channel, new spot channel (colour, solidity), merge spot channel, channel options (colour indicates masked/selected areas), load channel as selection, save selection as channel
- [ ] Alpha channels: paint/edit with all tools, levels/curves on channel, channel as mask source
- [ ] Paths panel: work path, saved paths, clipping path designation (flatness), path thumbnails
- [ ] Pen tool: standard/freeform/curvature pen, anchor add/delete/convert point, rubber band preview, auto add/delete, path vs shape vs pixels mode
- [ ] Path operations: fill path (contents, mode, opacity, feather, anti-alias), stroke path (tool choice, simulate pressure), make selection from path (feather, anti-alias, operation), make work path from selection (tolerance), duplicate/delete path, export paths
- [ ] Direct selection / path selection tools: move anchors/segments, align/distribute path components, combine shapes operations
- [ ] Selection marching-ants animation, selection edge hide (Ctrl+H), selection bounds readout
- [ ] Copy/paste with selection: copy merged, paste in place, paste into, paste outside; clipboard image import sizing
- [ ] Delete/clear, Fill dialog (contents incl. content-aware, pattern, history, black/white/grey, colour; mode, opacity, preserve transparency), Stroke dialog (width, colour, location, mode, opacity)
- [ ] Content-aware fill workspace (§9) entry from selection

## 7. Painting & Brush Engine

- [ ] Brush tool, Pencil tool (auto-erase), Colour Replacement tool (mode, sampling continuous/once/background swatch, limits, tolerance, anti-alias)
- [ ] Brush settings panel: size, flip X/Y, angle, roundness, hardness, spacing; tip preview stroke
- [ ] Brush tip shapes: round, sampled/custom tips (define brush preset from selection), erodible tips, airbrush tips, bristle tips (shape, bristles, length, thickness, stiffness, angle, spacing)
- [ ] Shape Dynamics: size/angle/roundness jitter + control (off/fade/pen pressure/pen tilt/stylus wheel/rotation), minimum diameter/roundness, flip jitters
- [ ] Scattering: scatter both axes, count, count jitter + control
- [ ] Texture: pattern, invert, scale, texture each tip, mode (multiply/subtract/darken/overlay/colour dodge/burn/linear burn/hard mix/height), depth, minimum depth, depth jitter + control
- [ ] Dual Brush: second tip, mode, size, spacing, scatter, count
- [ ] Colour Dynamics: apply per tip, foreground/background jitter, hue/saturation/brightness/purity jitter
- [ ] Transfer: opacity jitter + control, flow jitter + control, wetness/mix jitter (mixer)
- [ ] Brush pose: tilt X/Y override, rotation override, pressure override
- [ ] Noise, wet edges, build-up (airbrush), smoothing (pulled string mode, stroke catch-up, catch-up on stroke end, adjust for zoom), protect texture
- [ ] Brush presets panel: groups/folders, search, preset thumbnails + stroke preview, save preset with tool settings/colour/size, import/export .abr, legacy brushes, brush size/opacity keyboard ([ ] , number keys, Shift+number flow)
- [ ] Symmetry painting: vertical, horizontal, dual axis, diagonal, wavy, circle, spiral, parallel lines, radial, mandala — segment count, transform symmetry path, show/hide symmetry
- [ ] Mixer Brush: load brush, clean brush, load after stroke, clean after stroke, wet/load/mix/flow sliders, sample all layers, presets (dry/moist/wet/heavy mixes)
- [ ] History Brush: source state/snapshot, mode, opacity, flow; Art History Brush: style (tight/medium/loose/long/curl/dab), area, tolerance
- [ ] Eraser: brush/pencil/block modes, erase to history; Background Eraser (sampling, limits, tolerance, protect foreground colour); Magic Eraser (tolerance, contiguous, sample all layers, opacity)
- [ ] Clone Stamp (§9), Pattern Stamp (pattern, aligned, impressionist)
- [ ] Gradient tool (§8), Paint Bucket (fill foreground/pattern, tolerance, contiguous, anti-alias, all layers)
- [ ] Pen/stylus: pressure, tilt, rotation, tangential pressure; Windows Ink / tablet driver equivalents in Tauri; touch painting
- [ ] Brush stroke latency tier behaviour per plan (preview stroke reconciles to server stroke)
- [ ] Paint on masks/channels/adjustment masks with same engine; paint with blend modes incl. Behind/Clear
- [ ] Fill/paint with patterns: pattern presets, define pattern, pattern scale/angle in fill layers

## 8. Colour Picking, Swatches & Gradients

- [ ] Colour Picker dialog: HSB/RGB/Lab/CMYK fields, hex, colour field+slider, gamut warning + closest CMYK, web-safe warning, only web colours, add to swatches, colour libraries (Pantone, HKS, Toyo, Trumatch, Focoltone, DIC, ANPA) with book search
- [ ] Eyedropper: sample size (point, 3×3 … 101×101 average), sample all layers / current & below / adjustment-only variants, ring preview, Alt sets background
- [ ] Colour sampler tool: up to 10 samplers, Info panel readouts per sampler, delete/clear samplers, sampler persistence in PSD
- [ ] Colour panel: sliders per mode (RGB/HSB/CMYK/Lab/grayscale/web), spectrum bar, out-of-gamut indicator
- [ ] Swatches panel: preset libraries, groups/folders, add/delete/rename swatch, search, swatch size, import/export .aco/.ase, legacy swatches, foreground/background from swatch (Alt = background)
- [ ] Gradient tool: linear/radial/angle/reflected/diamond, reverse, dither, transparency, gradient presets + groups
- [ ] Gradient Editor: colour/opacity stops, midpoint, stop location, colour model per stop, noise gradients (roughness, colour model, restrict colours, add transparency, randomize), save/load .grd, gradient type solid/noise
- [ ] Gradient fill layer + gradient overlay reuse editor; on-canvas gradient editing handles
- [ ] Patterns panel: presets, groups, define pattern, import/export .pat, pattern preview fill
- [ ] Info panel: cursor position, colour values (first/second readout modes), selection/layer dimensions, tool hints, document profile/status
- [ ] Histogram panel: channel views (RGB, colours, luminosity, individual), expanded/all-channels view, statistics (mean, std dev, median, pixels, level, count, percentile, cache level), refresh + uncached warning
- [ ] Libraries panel equivalent: server asset libraries (colours, gradients, brushes, graphics, text styles), share library, place linked library graphic

## 9. Retouching & Repair

- [ ] Spot Healing Brush: content-aware / create texture / proximity match, sample all layers, brush dynamics
- [ ] Healing Brush: source sample (Alt-click), aligned, source document/layer, diffusion, pattern source
- [ ] Patch tool: source/destination, transparent, content-aware patch (structure/colour sliders), selection adaptation
- [ ] Content-Aware Move: move/extend modes, structure/colour adaptation, transform on drop
- [ ] Content-Aware Fill workspace: sampling area overlay brush add/subtract, auto sampling options (rectangular/custom/object), fill settings (colour adaptation, rotation adaptation, scale, mirror), output to current/new layer/duplicate, preview pane
- [ ] Remove tool (AI object removal brush, sample all layers, remove after each stroke toggle)
- [ ] Clone Stamp: aligned, sample modes (current/current & below/all layers, ignore adjustment layers), clone source panel (5 sources, offset, scale, rotation, flip, show overlay + opacity/blend/clipped/auto-hide)
- [ ] Red Eye tool: pupil size, darken amount
- [ ] Blur / Sharpen / Smudge tools: strength, sample all layers, finger painting (smudge), protect detail (sharpen)
- [ ] Dodge / Burn: range shadows/midtones/highlights, exposure, protect tones, airbrush build-up
- [ ] Sponge: saturate/desaturate, flow, vibrance toggle
- [ ] Generative Fill (server AI): text prompt, variations (3+), generate similar, reference image, layer mask from selection, generative layer type with variation thumbnails, feedback/rating, content credentials
- [ ] Generative Expand: crop-expand with prompt, variations
- [ ] Generative Upscale / Enhance detail (server AI) with scale factors
- [ ] Remove Background (one-click, subject mask), sky replacement (sky presets, custom sky, foreground lighting, colour adjustment, output new layers)
- [ ] Neural/AI retouch: portrait enhancements (skin smoothing, expression, age, gaze, hair), landscape mixer, depth blur, harmonization, colour transfer, style transfer, super zoom, JPEG artifact removal, photo restoration, colourize (see also §17)
- [ ] Dust & Scratches, Despeckle, Reduce Noise as retouch steps (§17 filters)

## 10. Transform, Warp & Distort

- [ ] Free Transform (Ctrl+T): scale, rotate, skew, distort, perspective, warp modes; reference point, numeric fields (X/Y/W/H/rotation/skew), interpolation method, commit/cancel, transform again (Ctrl+Shift+T, with copy Alt)
- [ ] Transform commands: Scale, Rotate, Skew, Distort, Perspective, Warp, Rotate 180/90 CW/90 CCW, Flip Horizontal/Vertical
- [ ] Warp: preset styles (arc, arch, bulge, shell, flag, wave, fish, rise, fisheye, inflate, squeeze, twist, custom), bend, horizontal/vertical distortion, split warp grid (horizontal/vertical/cross), warp grid density, convert anchor points
- [ ] Puppet Warp: mesh density (few/normal/many), expansion, pin placement, rotate pin (Alt), depth ordering pins, mesh visibility, mode rigid/normal/distort
- [ ] Liquify workspace: forward warp, reconstruct, twirl CW/CCW, pucker, bloat, push left, freeze mask, thaw mask, face-aware liquify (eyes size/height/width/tilt/distance, nose height/width, mouth smile/upper/lower lip/width/height, face shape forehead/chin/jaw/width), brush size/density/pressure/rate, reconstruct options, mesh save/load, mask options, backdrop, smart object liquify as smart filter
- [ ] Perspective Warp: layout mode quad planes, warp mode drag, straighten lines, auto snap, angle readouts
- [ ] Content-Aware Scale: protect skin tones, protect alpha channel, amount
- [ ] Lens Correction filter workspace (§17); Adaptive Wide Angle; Vanishing Point (§17)
- [ ] Align/distribute/transform multiple layers + linked layers together; transform selection/path/type/shape
- [ ] Transform smart object non-destructively; transform with layer styles scaling option
- [ ] Measure tool: measure line, scale setting (pixels per unit), measurement log panel, record measurements, export measurements CSV, count tool integration

## 11. Colour, Tone & Adjustments

- [ ] Adjustment layers + destructive Image > Adjustments equivalents for every item below, with clipping to layer below, mask, blend mode, opacity
- [ ] Brightness/Contrast (legacy toggle); Levels: input/output sliders, channel select, eyedroppers black/grey/white, auto options (enhance monochrome/contrast/per-channel, clip %, target colours, snap neutral midtones), histogram clipping preview (Alt-drag)
- [ ] Curves: point curve + draw curve, channel select, input/output fields, auto, eyedroppers, curve display options (light/pigment, grid size, channel overlays, histogram, baseline, intersection line), preset curves, smooth, pencil-to-points conversion
- [x] Exposure: exposure, offset, gamma correction (32-bit HDR workflow) — verified 2026-12-30 (PLAN 27): `exposureValue` unclamped linear-float EV/offset/gamma (catalogue status handled, adjustments probe + unit test), exposure adjustment layer doubles an HDR highlight past white unclamped in the float compositor/export (`image-depth.test.ts`)
- [ ] Vibrance: vibrance + saturation; Hue/Saturation: master + per-range (reds…magentas) hue/sat/lightness, colourize, overlap sliders on spectrum bars
- [ ] Colour Balance: shadows/midtones/highlights cyan-red/magenta-green/yellow-blue, preserve luminosity
- [ ] Black & White: per-colour sliders, tint + tint colour, auto, preset filters (red/yellow/green/blue/infrared)
- [ ] Photo Filter: preset filters, colour, density, preserve luminosity
- [ ] Channel Mixer: output channel, source sliders, constant, monochrome, total readout
- [ ] Colour Lookup: 3DLUT file, abstract profile, device link profile presets
- [ ] Invert; Posterize levels; Threshold level + histogram; Gradient Map (gradient, dither, reverse)
- [ ] Selective Colour: colours (reds…neutrals/blacks), CMYK sliders, relative/absolute
- [ ] Shadows/Highlights: shadows/highlights amount, tone, radius, colour correction, midtone contrast, black/white clip, save defaults — PLAN 27: amount/tone/radius (tone masks read radius-blurred luminance in preview + float compositors), colour correction, midtone contrast and black/white clip live; save defaults persists per-account parameters over the built-ins and seeds new layers (panel save/reset, `image.adjustmentDefaults/saveAdjustmentDefaults`)
- [ ] HDR Toning: method (exposure & gamma, highlight compression, equalize histogram, local adaptation with radius/strength/detail/shadow/highlight/vibrance/saturation, curve) — PLAN 27: all five methods live on the float master unclamped, local adaptation as base/detail decomposition over radius-blurred luminance, curve extrapolates past white, save defaults persists per-account parameters over the built-ins and seeds new layers; remains: Photoshop-exact local-adaptation fidelity
- [ ] Desaturate; Match Colour (source image/layer, luminance/colour intensity/fade, neutralize, target stats); Replace Colour (fuzziness, selection preview, hue/sat/lightness transform); Equalize; Variations dialog (fine/coarse, shadows/midtones/highlights/saturation, clip)
- [ ] Apply Image: source document/layer/channel, invert, blending mode, opacity, preserve transparency, mask channel
- [ ] Calculations: two sources, blending, opacity, mask, result (new channel/selection/document)
- [ ] Auto Tone, Auto Contrast, Auto Colour commands
- [ ] Adjustment presets save/load per adjustment (.alv/.acv/.ahu/etc. equivalents)
- [ ] Properties panel editing for adjustment layers with before/after toggle, clip toggle, visibility
- [ ] Colour modes: Bitmap (resolution, method: threshold/pattern dither/diffusion dither/halftone screen/custom pattern, angle/frequency/shape), Grayscale, Duotone (monotone–quadtone inks, curves per ink, overprint colours), Indexed Colour (palette: exact/system/web/adaptive/perceptual/selective/custom/local, colours, forced, transparency, matte, dither diffusion/pattern/noise + amount, preserve exact colours), RGB, CMYK, Lab, Multichannel
- [ ] Mode conversion warnings (flatten, discard adjustment layers, profile handling), convert with/without flatten
- [ ] Bit depth 8/16/32 bits per channel conversion, 32-bit float operations throughout, HDR merge + toning (§16/§18) — PLAN 27 evidence: 8/16/32 conversion clamps/drops/gains masters; float pixel tools, destructive+gallery filters, retouch, smart filters and full compositor stack (blend/mask/clipping/styles/fill/adjustment) run exact-float unclamped, HSL blend modes clamp to display cube; remains: HDR merge + toning parity (§16) and any operation outside that stack
- [ ] Assign Profile, Convert to Profile (engine, intent, black point compensation, dither, flatten option), proof setup (§14)
- [ ] Gamut warning, proof colours, out-of-gamut colour correction workflow
- [ ] Colour Settings dialog (§14): working spaces RGB/CMYK/gray/spot, policies, conversion options, advanced controls (desaturate monitor colours, blend RGB colours using gamma, blend text colours using gamma)
- [ ] Spot colours end-to-end: spot channels, spot in duotone/indexed, print separations preview
- [ ] Alpha/transparency handling in every mode; premultiplied vs straight alpha export options

## 12. Type

- [ ] Horizontal/vertical type tool, horizontal/vertical type mask tool
- [ ] Point type vs paragraph (area) type, convert between, text box resize with handles, overflow indicator
- [ ] Type on a path: place on path, flip, move start/end, baseline shift on path; type inside closed path
- [ ] Character panel: font family/style (search, favourites, recent, variable fonts axes), size, leading, kerning (metrics/optical/manual), tracking, vertical/horizontal scale, baseline shift, colour, faux bold/italic, all/small caps, superscript/subscript, underline, strikethrough, language, anti-alias method (none/sharp/crisp/strong/smooth/mac/windows)
- [ ] Paragraph panel: alignment (left/centre/right/justify last left/centre/right/justify all), indents first/left/right, space before/after, hyphenate toggle, justification + hyphenation dialogs
- [ ] OpenType features: standard/discretionary ligatures, contextual alternates, swash, stylistic alternates, titling alternates, ordinals, fractions, slashed zero, figure styles (lining/oldstyle, proportional/tabular), stylistic sets 1–20, ornaments, superscript/subscript OpenType
- [ ] Warp Text: styles (arc, arch, bulge, flag, wave, fish, rise, fisheye, inflate, squeeze, twist, shell, custom), bend, horizontal/vertical distortion, orientation
- [ ] Convert type to shape, to work path, rasterize type; create work path from type
- [ ] Font matching (AI identify font from image region), missing font handling (substitution, resolve, faux styles), activate fonts equivalent (server font library)
- [ ] Variable font axis sliders (weight/width/slant/optical size/custom) live
- [ ] Colour fonts (COLR/CPAL, SVG-in-OpenType) rendering + rasterize
- [ ] Emoji + glyphs panel: insert glyph, alternates for selected glyph, recent glyphs, font search in glyphs
- [ ] Spell check, find/replace text across layers, check spelling dialog
- [ ] Paragraph/character styles for type layers: create, apply, redefine, clear overrides, style groups, import/export
- [ ] Lorem ipsum fill, placeholder text; paste text preserving/formatting options
- [ ] East Asian type options: vertical text, tate-chu-yoko, mojikumi, kinsoku, ruby/furigana status; Middle Eastern: RTL direction, digits, kashida, ligatures
- [ ] Type layer transform, layer styles on type, clipping/adjustment interplay, editable after PSD round-trip
- [ ] Font size/leading keyboard shortcuts; commit/cancel editing (Ctrl+Enter/Esc); double-click layer thumbnail edits

## 13. Vector Shapes in Raster

- [ ] Rectangle, rounded rectangle (radius per corner, live shape properties), ellipse, polygon (sides, star ratio, smooth corners/indent), line (weight, arrowheads start/end width/length/concavity), custom shape (library, presets, define custom shape from path)
- [ ] Live shape properties panel: dimensions, corner radius linking, polygon sides/star, transform
- [ ] Shape fill: solid/gradient/pattern/none; stroke: colour/gradient/pattern, width, align inside/centre/outside, cap, corner, dash pattern + offset
- [ ] Shape path operations: combine, subtract front, intersect, exclude overlap, merge shape components
- [ ] Frame tool (rectangle/ellipse frames, stroke/fill, image placement + transform inside frame)
- [ ] Shape layer rasterize, convert to smart object, copy SVG/CSS attributes (copy shape as SVG, copy CSS)
- [ ] Paste SVG/Illustrator paths as shape layer / smart object / path / pixels options
- [ ] Shape presets (.csh), custom shape library groups, search
- [ ] Pixel snapping for shapes, align edges toggle

## 14. Colour Management & Proofing

- [ ] ICC profile embed/extract on every format that supports it; missing/mismatched profile dialogs (use embedded, convert to working, discard, assign) with per-open remember — PLAN 27 evidence: JPEG APP2, PNG iCCP, JPEG 2000 JP2/JPX restricted-ICC `colr`, PSD/PSB resource 1039, TIFF tag 34675 (classic + BigTIFF), WebP ICCP (VP8X synthesised for simple files) AVIF/HEIC `colr`/`prof` (ipma-associated, iloc shifted) and JPEG XL codestream metadata (ffmpeg/libjxl; embed/strip on existing stills re-encode losslessly, animated/partial codestreams refuse by name) embed/extract/strip with authored matrix profiles, pixel conversion on export, embed configurable per export, named refusals for formats with no ICC carrier, embed/strip on existing files from the colour panel, and the use-embedded/convert/assign/discard dialog with per-profile remember honoured on open, place, replace contents and load-into-stack under the per-mode colour policy; authored CMYK (coated/uncoated, prtr/Lab PCS) and gray (gamma/dot-gain, mntr/XYZ PCS, kTRC) profiles with A2B/B2A LUTs (mft2 default, mAB configurable; dot gain/ink limit/GCR/gamma/grid/intent/platform configurable) embed into existing files, declare CMYK/grayscale mode on use-embedded, and convert to the working space through their LUTs on open/place/stack (mft1/mft2/mAB/mBA parse+apply, lcms cross-checked; CMYK separation recovered from the RGB backing store); remains: third-party CMYK/gray/LUT profile conversion (unrecognised profiles preserved by name, conversion from them refused by name) and CMYK/gray pixel export (refused by name, RGB pixels are not misdeclared)
- [x] Working spaces: sRGB, Adobe RGB (1998), ProPhoto RGB, Display P3, custom RGB (primaries, gamma, white point), CMYK profiles (coated/uncoated/newsprint/custom ink setup: ink colours, dot gain curves, separation type GCR/UCR, black generation, total ink limit, UCA), gray gamma/dot gain, spot dot gain — PLAN 27 evidence: authored working-space and custom RGB matrix profiles (primaries xy, white xy, gamma configurable in the colour panel and API; conversion reads the profile's own tags; degenerate geometry refuses by name) and CMYK coated/uncoated/newsprint/custom-ink plus gray gamma/dot-gain profiles with LUT conversion (solid ink colours, GCR/UCR separation, black generation, UCA, ink limit, spot ink colour and spot dot gain baked into the LUTs); a separate fifth spot channel is not authored
- [ ] Rendering intents: perceptual, relative colorimetric, saturation, absolute colorimetric; black point compensation; dither 8-bit
- [x] Colour management policies per mode (preserve embedded, convert to working, off) + profile mismatch/missing warnings toggles — PLAN 27 evidence: RGB/CMYK/gray preserve/convert/off/ask policies with ask-on-mismatch and ask-on-missing toggles and remembered per-profile exceptions, persisted per account (`_colour-policy.json`, colour panel toggles), applied on open, place, replace contents and load-into-stack with the dialog honouring the policy
- [ ] Custom Proof Condition: device to simulate, preserve numbers, intent, black point, simulate paper colour, simulate black ink; proof presets save/load; proof colours toggle (Ctrl+Y), gamut warning (Ctrl+Shift+Y) with warning colour
- [ ] Soft proofing accuracy vs print output; monitor profile handling in Tauri/browser (display P3/sRGB detection)
- [ ] Convert to profile batch + assign in actions; profile conversion in Export As / Save for Web (convert to sRGB toggle)
- [ ] Colour picker gamut warnings per working CMYK; Info panel second readout CMYK/Lab proof values
- [ ] HDR display output (32-bit, PQ/HLG preview status), wide-gamut canvas rendering pipeline — PLAN 27: 32-bit float document/export live, preview is the clamped 8-bit cache; remains: PQ/HLG HDR display output and wide-gamut canvas pipeline

## 15. Filters — Gallery & Classic

- [ ] Filter Gallery workspace: categories, preview thumbnails, effect stack (add/remove/reorder layers of effects), per-effect sliders, zoom preview
- [ ] Smart Filters: apply filters to smart objects non-destructively, edit/reorder/delete, smart filter mask (paint, density/feather), blending options per filter (mode/opacity), convert for smart filters prompt
- [ ] Last filter repeat (Ctrl+F), fade filter (Ctrl+Shift+F: mode/opacity)
- [ ] Convert for Smart Filters; filter availability by mode/depth matrix honoured (greyed with reason)
- [ ] 3D filters status (§20); Adaptive Wide Angle; Camera Raw Filter (§16); Lens Correction (auto correction, chromatic aberration, vignette, transform perspective, scale, edge extension); Liquify (§10); Vanishing Point (planes, stamp/brush/marquee in perspective, render grids, return as layer)
- [ ] Blur: Average, Blur, Blur More, Box Blur, Gaussian Blur, Lens Blur (depth map source, iris shape, specular highlights, noise), Motion Blur (angle/distance), Radial Blur (spin/zoom, quality, centre), Shape Blur, Smart Blur (radius/threshold/quality/mode), Surface Blur
- [ ] Blur Gallery: Field Blur, Iris Blur, Tilt-Shift, Path Blur, Spin Blur — pins, bokeh controls (light range, bokeh colour), noise, save mask to channel, high quality preview
- [ ] Distort: Displace (scale, stretch/tile, displacement map file), Pinch, Polar Coordinates, Ripple, Shear (curve, undefined areas), Spherize, Twirl, Wave (generators, wavelength/amplitude, type), ZigZag, Glass, Ocean Ripple (legacy)
- [ ] Noise: Add Noise (amount, gaussian/uniform, monochromatic), Despeckle, Dust & Scratches (radius/threshold), Median, Reduce Noise (strength, preserve details, reduce colour noise, sharpen details, JPEG artifact removal, per-channel advanced)
- [ ] Pixelate: Colour Halftone, Crystallize, Facet, Fragment, Mezzotint, Mosaic, Pointillize
- [ ] Render: Clouds, Difference Clouds, Fibers, Lens Flare (brightness, lens type, centre), Lighting Effects (lights, properties, texture channel, bump), Tree, Picture Frame, Flame (legacy render generators status)
- [ ] Sharpen: Sharpen, Sharpen Edges, Sharpen More, Smart Sharpen (amount/radius/reduce noise, remove gaussian/lens/motion blur, shadow/highlight fade), Unsharp Mask (amount/radius/threshold)
- [ ] Stylize: Diffuse, Emboss, Extrude, Find Edges, Oil Paint (stylization, cleanliness, scale, bristle detail, shine, lighting), Solarize, Tiles, Trace Contour, Wind
- [ ] Other: Custom convolution kernel (5×5, scale, offset), High Pass, HSB/HSL, Maximum (preserve shape), Minimum, Offset (wrap/repeat/transparent)
- [ ] Artistic (gallery): Coloured Pencil, Cutout, Dry Brush, Film Grain, Fresco, Neon Glow, Paint Daubs, Palette Knife, Plastic Wrap, Poster Edges, Rough Pastels, Smudge Stick, Sponge, Underpainting, Watercolour
- [ ] Brush Strokes: Accented Edges, Angled Strokes, Crosshatch, Dark Strokes, Ink Outlines, Spatter, Sprayed Strokes, Sumi-e
- [ ] Sketch: Bas Relief, Chalk & Charcoal, Charcoal, Chrome, Conté Crayon, Graphic Pen, Halftone Pattern, Note Paper, Photocopy, Plaster, Reticulation, Stamp, Torn Edges, Water Paper
- [ ] Texture: Craquelure, Grain, Mosaic Tiles, Patchwork, Stained Glass, Texturizer (texture source, scale, relief, light)
- [ ] Digimarc/embed watermark status documented
- [ ] Filter performance: tiled server execution with progress + cancel for large images

## 16. Camera Raw & HDR

- [ ] Camera Raw workspace (open RAW + filter on layers): histogram, clipping indicators, white balance (as shot/auto/daylight/cloudy/shade/tungsten/fluorescent/flash/custom, temperature/tint eyedropper), exposure, contrast, highlights, shadows, whites, blacks, texture, clarity, dehaze, vibrance, saturation
- [ ] Tone curve panel (parametric regions + point curve per channel), colour mixer HSL per colour range, colour grading wheels (shadows/midtones/highlights/global, blending, balance), detail (sharpening amount/radius/detail/masking, noise reduction luminance/colour + detail/contrast/smoothness, AI denoise), optics (chromatic aberration, lens profile corrections, defringe), geometry (upright auto/level/vertical/full/guided, distortion, vertical/horizontal/rotate/scale/aspect, guided upright lines), effects (grain, vignetting), calibration (process version, shadow tint, red/green/blue primary hue/saturation), presets + snapshots, copy/paste settings, sync settings across images, filmstrip multi-image, save options (format, space, depth, resize, sharpening), open as smart object, done/cancel, default settings per camera/ISO/serial
- [ ] Local adjustments in Camera Raw: masking (subject, sky, background, people, objects, brush, linear/radial gradient, colour range, luminance range, depth range, intersect/add/subtract masks), per-mask exposure/colour/detail sliders, heal/clone in RAW, red-eye, crop/straighten, presets (adaptive subject/sky/portrait)
- [ ] Merge to HDR Pro: bracket alignment, remove ghosts, toning (edge glow, gamma, detail, exposure, shadow/highlight, vibrance/saturation, curve), 32-bit output, complete toning in ACR option — PLAN 27: 32-bit float output document/export live; bracket alignment is exposure-invariant median-threshold pyramid registration with subpixel resampling (configurable max shift), ghost removal is radiance-consistency masking against a selectable reference frame (amount + feather configurable, reference auto-picks closest to 0 EV), both panel-exposed and unit-verified on shifted/ghosted brackets; toning curve (luminance-ratio, extrapolating, panel presets + API points) and complete-toning-in-Camera-Raw (float-radiance develop source, seeded from merge toning, gamma folded into the point curve) live and unit-verified; remains: Photoshop-exact toning fidelity
- [ ] Photomerge panorama: layouts (auto/perspective/cylindrical/spherical/collage/reposition), blend images, vignette removal, geometric distortion correction, content-aware fill transparent areas
- [ ] Focus stacking (auto-blend layers: stack images, seamless tones/colours, content-aware fill)
- [ ] Auto-blend layers panorama/stack modes; image stack statistics (§18)
- [ ] Lens profile database equivalent (server), custom lens profile creation status

## 17. Neural / AI Filters & Generative

- [ ] Neural Filters workspace: filter list with download/model status, preview, output options (current layer/new layer/smart filter/mask), beta vs featured grouping
- [ ] Skin Smoothing; JPEG Artifacts Removal; Super Zoom (enhance image details, enhance face, scale); Photo Restoration (enhance face, enhance photo, scratch reduction); Colourize (focal points); Depth Blur (focal range/strength, output depth map); Harmonization (reference layer, strength); Landscape Mixer (season/time presets, custom reference); Style Transfer; Makeup Transfer; Smart Portrait (expression, facial age, gaze, hair thickness, head direction, light direction, happiness/surprise/anger); Depth-Aware Haze; Colour Transfer
- [ ] Generative Fill / Expand / Remove / Upscale (§9) with prompt history, variations, similar generation
- [ ] Select Subject/Sky/Background/People, Object Selection finder, Remove Background, sky replacement (§6/§9) on server models
- [ ] AI denoise + raw enhance (super resolution, raw details) in Camera Raw
- [ ] Content Credentials (C2PA): attach provenance, verify credentials panel, export with credentials
- [ ] Model management: server model versions pinned per operation, operation records which model/version produced a layer (reproducibility), offline/queue behaviour for GPU jobs with progress + cancel
- [ ] AI usage guardrails: prompt filtering status, generated-content labelling in metadata

## 18. Analysis, Measurement & Stacks

- [ ] Image stack modes: Mean, Median, Maximum, Minimum, Range, Standard Deviation, Variance, Skewness, Kurtosis, Entropy, Summation (smart object stack)
- [ ] Histogram/statistics (§8); measurement log + scale (§10); count tool groups export
- [ ] Colour samplers + info readouts (§8); ruler/measure units calibration
- [ ] DICOM windowing/overlay status if supported; FITS stretch status

## 19. History, Undo & Snapshots

- [ ] History panel: state list with tool icons, click to revert, current state indicator, history options (auto-create first snapshot, new snapshot on save, allow non-linear history, make layer visibility changes undoable)
- [ ] Undo/Redo (Ctrl+Z / Ctrl+Shift+Z), step backward/forward (Ctrl+Alt+Z / Ctrl+Shift+Alt+Z), history states count preference (1–1000)
- [ ] Snapshots: create (full document / merged layers / current layer), rename, delete, source for history brush, snapshot from save
- [ ] New document from history state/snapshot; duplicate state
- [ ] History brush + art history brush source selection (§7)
- [ ] Clear history (purge) with memory reclaim; history persistence across save/reopen status
- [ ] Edit log: metadata log (session/detailed), save log to file/metadata, history log in File Info

## 20. 3D, Video & Timeline

- [ ] 3D layers: import model (OBJ/DAE/3DS/U3D/KMZ), 3D workspace panels (scene, meshes, materials, lights), render, rasterize, export 3D layer, 3D postcard, shape from layer, mesh from depth map, bump/normal map generation, cross-section, print settings (3D printer profile) — or explicit in-app status per sub-feature
- [ ] Video timeline panel: create video timeline / frame animation, frame rate, work area, playhead, zoom timeline, onion skins
- [ ] Video layers/groups: import video (MP4/MOV/AVI etc.), trim in/out, split at playhead, lift/extract, replace footage, interpret footage (frame rate, alpha), video layer blend/opacity keyframes
- [ ] Keyframes: position, opacity, style, global lighting, text warp, mask position/shape, filter parameters; keyframe navigation, interpolation hold/linear
- [ ] Frame animation: new/duplicate/delete frames, frame delay, tween animation (position/opacity/effects), reverse frames, flatten frames into layers, make frames from layers, optimise animation, copy/paste frames
- [ ] Audio track: add audio, volume, fade in/out, mute; render video export (H.264/QuickTime formats, size, frame rate, range, alpha channel)
- [ ] Animated GIF export via Save for Web (looping, frame disposal, dither)
- [ ] Cinemagraph / timeline layer comps interplay

## 21. Actions, Batch, Scripts & Plugins

- [ ] Actions panel: sets, actions, steps expand/collapse, play, record, stop, insert menu item, insert stop (message, allow continue), insert path, playback options (accelerated/step-by-step/pause), modal control toggles per step, step include/exclude checkboxes
- [ ] Action options: name, set, function key + modifiers, colour; conditional actions (if document/layer/selection conditions, then/else action)
- [ ] Button mode; action sets save/load (.atn), append/replace, legacy actions, sample actions library
- [ ] Batch automation: source folder/opened files/import, destination folder/save-and-close/none, file naming tokens + serial, errors log file, override action open/save commands, suppress dialogs/colour warnings, subfolders include
- [ ] Droplet equivalent: saved batch preset runnable from file drop / omnibar
- [ ] Image Processor: source, destination, file types JPEG/PSD/TIFF with quality/resize/ICC, run action, preferences (copyright, metadata)
- [ ] Scripting: server-side script API (JavaScript) with document/layer/selection/channel/path object model, script events manager (event → action/script), browse/run script file, scripts in menu
- [ ] Plugin architecture: filter plugins, file-format plugins, automation plugins, panel plugins (UXP-equivalent sandboxed server+client contract), plugin manager, marketplace status
- [ ] Variables / data-driven graphics: define variables (visibility, pixel replacement, text replacement), data sets import CSV, apply data set, export data sets as files
- [ ] Contact sheet / picture package / PDF presentation automations (§1)

## 22. Workspace, Panels & Customisation

- [ ] Workspaces: Essentials, 3D, Graphic and Web, Motion, Painting, Photography, Typography + custom save/delete/reset, workspace keyboard shortcuts, lock workspace
- [ ] Panels: Layers, Channels, Paths, Properties, Adjustments, Libraries, Colour, Swatches, Gradients, Patterns, Brushes, Brush Settings, Clone Source, History, Actions, Tool Presets, Navigator, Histogram, Info, Character, Paragraph, Character/Paragraph Styles, Glyphs, Layer Comps, Notes, Timeline, Measurement Log, Comments, Discover/learn panel equivalent, 3D, Learn, Extensions
- [ ] Panel docking: dock/undock/float, icon collapse, panel groups/tabs, resize, auto-collapse iconic panels, panel menu options per panel
- [ ] Options bar, toolbar customisation (§3), menus customisation (show/hide/colour menu items, save menu set)
- [ ] Keyboard shortcuts customisation: per command/tool/panel menu, conflict detection, save set (.kys), summary export, use legacy undo shortcuts toggle
- [ ] Context menus per target (layer, canvas, selection, path, type, artboard, guide, channel) via Dockflow context system
- [ ] Global toolbar contributions + omnibar commands for image operations (plan contract)
- [ ] UI colour theme (4 greys + custom via Dockflow theme vars), UI font size, UI scaling, highlight colour, canvas colour, border options
- [ ] Touch workspace / simplified toolbar status; presentation mode
- [ ] Home screen: recent files, new/open, tutorials, cloud documents, shared with you

## 23. Preferences & Performance

- [ ] General prefs: colour picker, HUD picker, image interpolation default, auto-update open documents, beep, dynamic colour sliders, export clipboard, use shift key for tool switch, resize image during place, always create smart objects when placing, skip transform when placing, legacy compositing status, reset preferences on quit
- [ ] Interface prefs: colour theme, canvas colour, border, UI font size/scaling, auto-collapse panels, auto-show hidden panels, open documents as tabs, enable floating document window docking, large tabs, tooltips, rich tooltips, show menu colours, language, text options (font preview size, missing glyph protection, enable type layer glyph alternates)
- [ ] Workspace prefs: auto-hide, show start workspace, recent file list count, persist cloud docs
- [ ] Tools prefs: double-click layer mask launches select-and-mask, spring-loaded keys timing, animated zoom, flick panning, zoom with scroll wheel, zoom resizes windows, zoom clicked point to centre, enable scrubby zoom, overscroll, use gestures, show transformation values, show reference point, rich cursors, precise cursors
- [ ] History & cache prefs: history states, cache levels (1–8), cache tile size, histogram cache
- [ ] File handling prefs: image previews, file extension case, save in background, auto save recovery interval, maximise PSD compatibility (always/never/ask), recent files, linked smart object update, camera raw JPEG/TIFF handling, ignore EXIF profile tag, ask before saving layered TIFF, enable legacy save as, do not append copy
- [ ] Performance prefs: memory usage slider + available RAM readout, graphics processor enable + advanced settings (drawing mode, use OpenCL equivalent, anti-alias guides/paths), scratch disks list + sizes, efficiency readout
- [ ] Cursors prefs: painting cursors, other cursors, brush preview colour
- [ ] Transparency & gamut prefs: grid size/colours, gamut warning colour/opacity
- [ ] Units & rulers prefs: ruler/type units, column size, point/pica size, new document preset resolutions (print/screen)
- [ ] Guides/grid/slices prefs: guide/grid colours+styles, gridline subdivisions, slice numbers
- [ ] Plug-ins prefs: additional folder, extension panels connection, generator enable, remote connections
- [ ] Type prefs: smart quotes, missing font protection, font preview, text engine (Latin/East Asian/Middle Eastern), show font names in English
- [ ] 3D prefs, technology previews toggles, product improvement / feedback settings
- [ ] GPU-accelerated features list honoured server-side with CPU fallback + status readout (plan tiers)
- [ ] Large document performance: tile streaming, mip pyramid, background operations with progress, cancel long ops, memory-pressure behaviour

## 24. Collaboration, Cloud & Sharing

- [ ] Cloud documents: save/open/list, offline cache, sync state, version history (§1)
- [ ] Invite to edit (co-editing live cursors/selections or lock-based status), invite to view/comment (branch agent/annie-even-94-96 hardening: highest accepted role wins, lock TTL clamped [5s,15min], future presence heartbeats rejected; live cursor/selection transport + follow mode open)
- [ ] Share for review: link, comment pins on canvas, resolve comments, guest commenting
- [ ] Comments panel: add pin comment, reply, resolve, delete, @mention, comment visibility on canvas
- [ ] Libraries sharing (§8); shared presets; team workspace status
- [ ] Adobe Fonts equivalent: server font activation + sync to document fonts
- [ ] Stock assets integration equivalent: search/place licensed stock, watermark preview, license on export
- [ ] Mobile companion / Photoshop on web equivalent status (same panel in browser at small widths)

## 25. Accessibility & Internationalisation

- [ ] Full keyboard operation: every tool, panel, dialog reachable; focus visible; panel cycling shortcuts
- [ ] Screen-reader labels for tools/panels/layers; layer list announced; canvas description/alt text per document + layer
- [ ] High-contrast UI theme; colour-blind safe proofing (simulate protanopia/deuteranopia proof presets)
- [ ] Scalable UI font + panel text; reduced motion honours OS setting; cursor size options
- [ ] i18n EN/CS/SK: every string, tool name, dialog, preset name, error message localised; locale number/date formats; CS/SK diacritics in type tool + font fallback
- [ ] RTL UI mirroring status; text direction in type (§12)
- [ ] Tooltips + rich tooltips localised; help/learn content localised or fallback noted

## 26. File Formats & Round-Trip Fidelity

- [ ] PSD read/write: layers/groups/masks/vector masks/clipping, adjustment+fill layers with parameters, layer styles (all effects + multiple instances), smart objects embedded/linked, type layers editable, shape layers, channels/alpha/spot, paths/clipping path, layer comps, guides, slices, annotations, colour samplers, ICC profile (resource 1039 embed/honour, PLAN 27), EXIF/XMP/IPTC, thumbnail, composite maximise-compatibility image
- [ ] PSB read/write incl. >30k dimensions; PSD limits surfaced with PSB guidance
- [ ] TIFF read/write: layers, alpha, spot, CMYK/Lab, 8/16/32-bit, compression (none/LZW/ZIP/JPEG), byte order, pyramid status, ICC, XMP — PLAN 27 evidence: 16-bit integer and 32-bit float TIFF read/write at full depth (float export composites masters); ICC tag 34675 embed/extract/honour on classic + BigTIFF (PLAN 27); remains: layered/spot/CMYK/Lab TIFF, compression+byte-order options, pyramid, XMP embedding
- [ ] PNG read/write: 8/16-bit, interlace, transparency, ICC/gamma chunks, metadata — PLAN 27 evidence: 16-bit PNG open/place/export at full uint16 precision; iCCP embed/extract/honour (PLAN 27); remains: interlace option, gamma chunk + metadata embedding
- [ ] JPEG read/write: quality scale, baseline/progressive, chroma subsampling, ICC/EXIF/XMP, CMYK JPEG
- [ ] WebP, AVIF, HEIC/HEIF, JPEG XL read/write with quality/lossless/alpha/ICC/HDR gain-map status — PLAN 27 evidence: HEIC gain-map (ISO 21496-1 hdrgm, binary tmap, Apple headroom) and JXL 16-bit read at full depth, gain-map-less HEIC depth follows libheif PNG writer; WebP ICCP, AVIF/HEIC colr/prof and JPEG XL codestream ICC embed/extract/honour with configurable embed + export space, JPEG XL write via ffmpeg/libjxl (lossless default, quality/distance + alpha configurable, 16-bit for 16/32-bit documents) (PLAN 27); remains: HEIC write (provisioned libheif has no HEVC encoder, ffmpeg has no HEIF muxer — refused by name) and HDR gain-map authoring for HEIC/JXL, JPEG XL animation write
- [ ] GIF read/write: indexed, transparency, animation frames/delays/disposal, dither
- [ ] PDF read (rasterise, §1) + PDF write (Photoshop PDF with layers/editing preservation, PDF/X presets, security, compression/downsample, output intent)
- [ ] SVG read (smart object) + write (shape layers, export-as SVG with styling options); EPS read/write (preview, encoding, halftone, transfer function); DCS 1.0/2.0 status
- [ ] OpenEXR read/write: half/float, channels, compression, alpha; Radiance HDR; Cineon/DPX; JPEG 2000 — PLAN 27 evidence: EXR scanline read/write (half/float/uint arbitrary channels with sampling, none/RLE/ZIPS/ZIP compression, associated alpha, chromaticities to linear sRGB, export depth/compression/alpha configurable, ffmpeg cross-verified; tiled/deep/PIZ/B44/DWA read via ffmpeg fallback) and Radiance HDR read/write (RGBE RLE/flat, XYZE read, orientations, PRIMARIES/EXPOSURE, alpha premultiplied over black on export); Cineon/DPX write from the float composite and JPEG 2000 writes JP2/JPX/J2K at 8/16-bit, lossless or lossy-ratio, via ffmpeg/libopenjpeg codestream in a Dockflow-authored container with sRGB/sYCC/CMYK enumerated or embedded authored ICC colour and capture resolution; remains: EXR tiled/deep and PIZ/B44/DWA write, JPM compound containers, JPX compositing layers and >16-bit JPEG 2000 samples
- [ ] RAW read via Camera Raw (§16) incl. DNG write/convert, XMP sidecars
- [ ] BMP, TGA (alpha, RLE), ICO, PCX, PBM/PGM/PPM/PAM, SGI, IFF, WBMP read/write status per format
- [ ] DICOM, FITS read/write status; video formats import/export (§20); 3D formats (§20)
- [ ] Preset formats: .abr brushes, .asl styles, .aco/.ase swatches, .grd gradients, .pat patterns, .atn actions, .tpl tool presets, .csh shapes, .kys shortcuts, .xmp camera raw presets, .cube LUTs, .icc profiles — import/export each
- [ ] Round-trip: open PSD → save PSD → reopen in Photoshop with no layer/style/type/smart-object loss (fixture corpus verified)
- [ ] Round-trip: Photoshop-saved PSD opened in Dockflow renders pixel-identical composite (tolerance stated in plan)
- [ ] Unknown/unsupported PSD features preserved opaquely on re-save where the format allows (tagged blocks pass-through)
- [ ] Clipboard: copy/paste image data with alpha + ICC, paste from other apps, copy merged
- [ ] Drag-drop files/layers between documents and from OS/file explorer; copy layer to other document

## 27. Core Engine

- [ ] Tile-based document model with mip pyramid; arbitrary canvas size to PSB limits; layer bounds beyond canvas
- [ ] Compositing: all blend modes, opacity/fill, masks, clipping, groups pass-through/isolated, adjustment layers, layer styles, smart filters — order-of-operations matches Photoshop
- [ ] Colour pipeline: working-space blending, gamma-correct blending option, 8/16/32-bit precision paths, dithering on depth reduction — PLAN 27 evidence: 16/32-bit precision paths end-to-end (decode, master, tools, filters, compositor, export), alpha compositing in linear light; remains: working-space/gamma-correct blending options and dithering on depth reduction
- [ ] Non-destructive editing default: adjustment/fill/smart/filter/mask stack re-editable at any time
- [ ] Undo/history over every operation incl. layer structure changes (§19)
- [ ] Background save + background export with progress; operations queue with cancel
- [ ] Deterministic rendering: same document + same operations = identical pixels (server, versioned engine)
- [ ] Crash safety: journaled operations, recovery to last consistent state (§1)
- [ ] Multi-document isolation: one document crash/op failure never takes down others or the shell

## 28. Menus (complete command surface)

### File / Edit
- [ ] File: New, Open, Browse, Open As Smart Object, Open Recent, Close, Close All, Close and Go to Bridge equivalent, Save, Save As, Save a Copy, Revert, Invite to Edit, Share for Review, Export (Quick Export, Export As, Export Preferences, Artboards/Layer Comps/Layers to Files, Colour Lookup Tables, Paths to Illustrator, Render Video, Data Sets as Files), Generate (Image Assets), Share, Search Adobe Stock equivalent, Place Embedded, Place Linked, Package, Automate (Batch, PDF Presentation, Create Droplet equivalent, Crop and Straighten, Contact Sheet II, Conditional Mode Change, Fit Image, Lens Correction, Merge to HDR Pro, Photomerge, Picture Package), Scripts, Import (variable data sets, annotations, video frames to layers, WIA support status), File Info, Print, Print One Copy, Exit equivalent
- [ ] Edit: Undo/Redo + step backward/forward, Fade, Cut, Copy, Copy Merged, Paste, Paste Special (in place/into/outside), Clear, Search, Check Spelling, Find and Replace Text, Fill, Stroke, Content-Aware Fill, Content-Aware Scale, Puppet Warp, Perspective Warp, Free Transform, Transform submenu, Auto-Align Layers, Auto-Blend Layers, Define Brush Preset, Define Pattern, Define Custom Shape, Purge, Adobe PDF Presets equivalent, Presets (Preset Manager, Migrate Presets, Export/Import Presets), Remote Connections, Colour Settings, Assign Profile, Convert to Profile, Keyboard Shortcuts, Menus, Toolbar, Preferences submenus

### Image / Layer / Type / Select
- [ ] Image: Mode submenu (Bitmap/Grayscale/Duotone/Indexed/RGB/CMYK/Lab/Multichannel/8-16-32 Bits/Colour Table), Adjustments submenu (all §11), Auto Tone/Contrast/Colour, Image Size, Canvas Size, Image Rotation submenu, Crop, Trim, Reveal All, Duplicate, Apply Image, Calculations, Variables (Define/Data Sets), Apply Data Set, Trap (CMYK), Analysis (Set Measurement Scale, Select Data Points, Record Measurements, Ruler/Count/Note tools, measurement scale markers)
- [ ] Layer: New (Layer, Layer from Background, Group, Group from Layers, Layer via Copy/Cut, Artboard, Artboard from Group/Layer, Frame from Layer, Convert to Frame), Duplicate, Delete (Layer/Hidden), Quick Export, Export As, Rename, Layer Style submenu (Blending Options, each effect, Copy/Paste/Clear, Global Light, Create Layers, Hide All Effects, Scale Effects), Smart Filters submenu (Convert for Smart Filters, Edit/Disable/Delete/Clear Smart Filters), New Fill Layer (Solid/Gradient/Pattern), New Adjustment Layer (all), Layer Mask (Reveal All/Hide All/Reveal Selection/Hide Selection/From Transparency/Delete/Apply/Enable/Disable/Link), Vector Mask (Reveal All/Hide All/Current Path/Delete/Enable/Disable/Link), Create/Release Clipping Mask, Smart Objects submenu (Convert, New via Copy, Edit/Replace/Export Contents, Relink to File, Update Modified, Update All, Convert to Layers, Stack Mode, Reveal in Explorer equivalent, Embed Linked, Embed All Linked, Convert to Linked), Video Layers submenu, Rasterize submenu, New Layer Based Slice, Group/Ungroup, Hide/Show Layers, Arrange submenu, Combine Shapes submenu, Align submenu, Distribute submenu, Lock Layers, Link/Unlink, Select Layers (All/Deselect/Similar), Find Layers, Merge Down/Visible, Flatten, Matting (Colour Decontaminate, Defringe, Remove Black/White Matte)
- [ ] Type: Panels (Character/Paragraph/Character Styles/Paragraph Styles/Glyphs), Anti-Alias submenu, Orientation, OpenType submenu, Extras (Strikethrough/Underline/All Caps/Small Caps/Superscript/Subscript), Warp Text, Create Work Path, Convert to Shape, Rasterize Type Layer, Match Font, Font Preview Size submenu, Language Options submenu, Update All Text Layers, Replace All Missing Fonts, Paste Lorem Ipsum, Load Default Type Styles, Save Default Type Styles
- [ ] Select: All, Deselect, Reselect, Inverse, All Layers, Deselect Layers, Find Layers, Isolate Layers, Colour Range, Focus Area, Subject, Sky, Background, People, Landscape, Select and Mask, Modify (Border/Smooth/Expand/Contract/Feather), Grow, Similar, Transform Selection, Edit in Quick Mask Mode, Load Selection, Save Selection, New 3D Extrusion status

### Filter / View / Window / Help
- [ ] Filter: Last Filter, Convert for Smart Filters, Filter Gallery, Adaptive Wide Angle, Camera Raw Filter, Lens Correction, Liquify, Vanishing Point, Neural Filters, Blur/Blur Gallery/Distort/Noise/Pixelate/Render/Sharpen/Stylize/Other submenus (all §15), Digimarc status
- [ ] 3D menu (all §20 items or status): New 3D Layer from File/Postcard/Plane/Volume, Merge 3D Layers, Export 3D Layer, Render, Print, Ground Plane, Paint System, UV Overlays, Cross Section, Camera views, Light presets, Materials, Split Extrusion
- [ ] View: Proof Setup submenu, Proof Colours, Gamut Warning, Pixel Aspect Ratio + correction, 32-Bit Preview Options, Zoom In/Out, Fit on Screen, 100%, 200%, Print Size, Flip Horizontal, Screen Mode submenu, Extras, Show submenu (all extras + Show None), Rulers, Snap, Snap To submenu, Lock Guides, Clear Guides, Clear Selected Artboard Guides, New Guide, New Guide Layout, Guides from Shape, Lock Slices, Clear Slices
- [ ] Window: Arrange submenu (tile/cascade/match zoom/location/rotation, consolidate all to tabs), Workspace submenu (save/delete/reset, keyboard shortcuts, lock), Extensions, panel toggles (Actions…Timeline, all §22), Options, Tools, document list
- [ ] Help: help home, tutorials, system info, about, feedback, updates status

## 29. Keyboard Shortcuts (default set, all rebindable)

- [ ] Tools: V move, M marquee, L lasso, W object/quick/magic, C crop, I eyedropper, J healing, B brush, S clone, Y history brush, E eraser, G gradient/bucket, O dodge/burn/sponge, P pen, T type, A path selection, U shape, H hand, R rotate view, Z zoom, D default colours, X swap colours, Q quick mask, F screen mode, Shift+letter cycles tool group
- [ ] File/edit: Ctrl+N/O/S/W/P, Ctrl+Shift+S Save As, Ctrl+Shift+Alt+S Save for Web, Ctrl+Alt+Shift+W quick export, Ctrl+Z undo, Ctrl+Shift+Z redo, Ctrl+Alt+Z step back, Ctrl+Shift+Alt+Z step forward, Ctrl+X/C/V, Ctrl+Shift+C copy merged, Ctrl+Shift+V paste in place, Ctrl+Alt+Shift+V paste into, Delete clear, Shift+F5 fill, Ctrl+T free transform, Ctrl+Shift+T transform again, Ctrl+Shift+Alt+T transform again with copy, Ctrl+Alt+0 fit on screen variants
- [ ] Layers: Ctrl+J layer via copy, Ctrl+Shift+J via cut, Ctrl+Shift+N new layer dialog, Ctrl+Alt+Shift+N new layer no dialog, Ctrl+G group, Ctrl+Shift+G ungroup, Ctrl+E merge down, Ctrl+Shift+E merge visible, Ctrl+Shift+Alt+E stamp visible, Ctrl+Alt+G clipping mask, Ctrl+[ / ] send backward/forward, Ctrl+Shift+[ / ] to back/front, Alt+[ / ] select layer below/above, Shift+Alt+[ / ] add to selection, Alt+,/. select bottom/top layer, number keys opacity, Shift+number fill, / lock transparent pixels, ,/. blend mode cycle with Shift+−/+, Alt+Shift+letter blend mode direct (N normal, M multiply, S screen, O overlay, etc.)
- [ ] Selections/paths: Ctrl+A all, Ctrl+D deselect, Ctrl+Shift+D reselect, Ctrl+Shift+I inverse, Ctrl+Alt+D feather, Shift+F6 feather dialog, Q quick mask, Ctrl+Enter path to selection, Enter commit path/type/transform, Esc cancel
- [ ] View: Ctrl+0 fit, Ctrl+1 100%, Ctrl+2 200%, Ctrl++/− zoom, Ctrl+R rulers, Ctrl+; guides, Ctrl+' grid, Ctrl+H extras, Ctrl+Shift+H target path, Ctrl+Y proof colours, Ctrl+Shift+Y gamut warning, Tab panels, Shift+Tab side panels, F full screen cycle
- [ ] Painting: [ ] brush size, Shift+[ ] hardness, number opacity, Shift+number flow, Alt+right-drag brush size/hardness HUD, Alt+click eyedropper from painting tools, Caps Lock precise cursor
- [ ] Type: Ctrl+Shift+L/C/R/J alignment, Ctrl+Shift+> / < size, Alt+arrows kerning/leading, Ctrl+Shift+X all caps, Ctrl+Shift+K small caps, Ctrl+Shift+U underline, Ctrl+Shift+/ strikethrough, Ctrl+Alt+T character panel, Ctrl+Alt+Shift+T paragraph panel
- [ ] Adjustment dialogs: Alt+Reset resets dialog, Ctrl+click curve point adds channel point, arrow keys nudge sliders, Shift+arrow ×10
- [ ] Nudge: arrows move layer/selection 1 px, Shift+arrows 10 px; transform arrows nudge
- [ ] Function keys + custom action keys (§21); shortcut set export/import (§22)
- [ ] macOS Cmd equivalents mapped through Dockflow keybinding registry; conflicts with shell bindings resolved and documented

## 30. Options Bar & Tool Behaviour Detail

- [ ] Move tool: auto-select layer/group, show transform controls, align/distribute buttons, 3D mode status
- [ ] Marquee/lasso/wand/quick/object selection options (§6) incl. selection operation buttons
- [ ] Crop options: ratio presets, W/H/resolution fields, clear, straighten, overlay menu, delete cropped pixels, content-aware, shield options, reset
- [ ] Frame tool: frame type, stroke width/colour, fill
- [ ] Eyedropper/colour sampler/ruler/note/count options (§8/§10)
- [ ] Healing/clone/pattern stamp options (§9) incl. source, aligned, sample mode, diffusion
- [ ] Brush/pencil/colour replacement/mixer/history/art history options: preset picker, size, hardness, opacity, flow, smoothing, angle, symmetry menu, pressure toggles for size/opacity
- [ ] Eraser/background/magic eraser options (§7)
- [ ] Gradient/bucket options (§8); blur/sharpen/smudge, dodge/burn/sponge options (§9)
- [ ] Pen/shape/path selection options: tool mode, path operations, fill/stroke, alignment, path arrangement
- [ ] Type options: orientation, font, style, size, anti-alias, alignment, colour, warp, panels toggles
- [ ] Hand/rotate/zoom options: scroll all windows, rotation angle/reset, zoom fit/fill/100/print size buttons, scrubby zoom, resize windows
- [ ] 3D tool options status (§20); slice tool options (style, dimensions)
- [ ] Options persist per tool across documents/sessions; reset tool restores defaults

## 31. Dialogs & Workspaces Detail

- [ ] Image Size / Canvas Size / New / Open dialogs (§1/§2) with live file-size estimate
- [ ] Fill / Stroke / Feather / Modify selection dialogs with preview where Photoshop previews
- [ ] Colour Picker, Gradient Editor, Contour Editor, Preset Manager (brushes/swatches/gradients/styles/patterns/contours/tools/shapes), Pattern picker, Custom Shape picker
- [ ] Layer Style dialog (§5), Blending Options, Layer Properties (name, colour), New Layer dialog (name, clipping, colour, mode, opacity, fill neutral colour)
- [ ] Adjustment dialogs/properties for every §11 item with preset load/save, auto options
- [ ] Filter dialogs for every §15 item with preview zoom/pan, channel preview
- [ ] Select and Mask, Content-Aware Fill, Liquify, Vanishing Point, Lens Correction, Adaptive Wide Angle, Perspective Warp, Puppet Warp, Camera Raw, Neural Filters, Filter Gallery, Blur Gallery, Lighting Effects, HDR Toning, Merge to HDR, Photomerge, Sky Replacement workspaces — each full-screen-equivalent in panel with commit/cancel and smart-filter integration
- [ ] Print dialog (§1), Proof Setup, Colour Settings, Assign/Convert Profile, Indexed Colour, Duotone, Bitmap, Colour Table dialogs
- [ ] Preferences dialog all panes (§23); Keyboard Shortcuts + Menus + Toolbar customisation dialogs (§22)
- [ ] Batch, Image Processor, Variables, Data Sets, Script Events Manager, Plug-in Manager dialogs (§21)
- [ ] File Info, Measurement Scale, Count, Notes dialogs; About/system info with GPU/engine versions
- [ ] Missing fonts / missing links / profile mismatch resolution dialogs with batch resolve

## 32. Presets & Content Libraries

- [ ] Built-in brush sets (general, dry media, wet media, special effects, legacy), swatch libraries, gradient sets, pattern sets, style sets, shape sets, tool preset sets, action sets, workspace sets, contour sets, colour lookup presets, camera raw presets, sky presets, artboard/device presets, new-document presets
- [ ] Preset Manager: load/append/replace/save/reset per type, rename/delete, thumbnail sizes
- [ ] User presets persist per account (localStorage + Postgres, data everywhere) and export/import as files
- [ ] Preset search across panels; preset groups/folders with drag reorder
- [ ] Sample/stock content: sample images, tutorial files status

## 33. Tool Inventory (each tool individually verified)

- [ ] Move tool; Artboard tool
- [ ] Rectangle Marquee; Elliptical Marquee; Single Row Marquee; Single Column Marquee
- [ ] Lasso; Polygonal Lasso; Magnetic Lasso
- [ ] Object Selection; Quick Selection; Magic Wand
- [ ] Crop; Perspective Crop; Slice; Slice Select
- [ ] Frame tool
- [ ] Eyedropper; 3D Material Eyedropper status; Colour Sampler; Ruler; Note; Count
- [ ] Spot Healing Brush; Healing Brush; Patch; Content-Aware Move; Red Eye; Remove tool
- [ ] Brush; Pencil; Colour Replacement; Mixer Brush
- [ ] Clone Stamp; Pattern Stamp
- [ ] History Brush; Art History Brush
- [ ] Eraser; Background Eraser; Magic Eraser
- [ ] Gradient; Paint Bucket; 3D Material Drop status
- [ ] Blur; Sharpen; Smudge
- [ ] Dodge; Burn; Sponge
- [ ] Pen; Freeform Pen; Curvature Pen; Add Anchor Point; Delete Anchor Point; Convert Point
- [ ] Horizontal Type; Vertical Type; Vertical Type Mask; Horizontal Type Mask
- [ ] Path Selection; Direct Selection
- [ ] Rectangle; Rounded Rectangle; Ellipse; Polygon; Line; Custom Shape
- [ ] Hand; Rotate View; Zoom
- [ ] Foreground/Background colour, Quick Mask, Screen Mode toolbar controls (§3)

## 34. Verification Matrices

### Blend-mode pixel verification (vs Photoshop reference swatches, 8/16/32-bit)
- [ ] Normal; Dissolve (seeded); Darken; Multiply; Colour Burn; Linear Burn; Darker Colour
- [ ] Lighten; Screen; Colour Dodge; Linear Dodge (Add); Lighter Colour
- [ ] Overlay; Soft Light; Hard Light; Vivid Light; Linear Light; Pin Light; Hard Mix
- [ ] Difference; Exclusion; Subtract; Divide
- [ ] Hue; Saturation; Colour; Luminosity
- [ ] Behind; Clear (painting/fill only)
- [ ] Pass-through group vs isolated group blending; clipped-layer blending; knockout shallow/deep; Blend If per channel

### Adjustment verification (reference image, per adjustment, layer + destructive)
- [ ] Brightness/Contrast; Levels; Curves; Exposure; Vibrance; Hue/Saturation; Colour Balance
- [ ] Black & White; Photo Filter; Channel Mixer; Colour Lookup; Invert; Posterize; Threshold
- [ ] Gradient Map; Selective Colour; Shadows/Highlights; HDR Toning; Desaturate; Match Colour; Replace Colour; Equalize; Variations

### Export matrix (each format × transparency × ICC × metadata × 8/16-bit where applicable)
- [ ] PNG; JPEG; WebP; AVIF; HEIC; JPEG XL; GIF; TIFF; PSD; PSB; PDF; SVG; EPS; OpenEXR; HDR; TGA; BMP; ICO

### Panel inventory (each panel: open/close/dock/float/search/options/persistence)
- [ ] Layers; Channels; Paths; Properties; Adjustments; Libraries; Colour; Swatches; Gradients; Patterns
- [ ] Brushes; Brush Settings; Clone Source; History; Actions; Tool Presets; Navigator; Histogram; Info
- [ ] Character; Paragraph; Character Styles; Paragraph Styles; Glyphs; Layer Comps; Notes; Timeline; Measurement Log; Comments; Discover; 3D; Frame/Artboard properties

### Document-size / performance verification
- [ ] 1k×1k photo edit end-to-end; 8k×8k layered; 30k×30k PSB open/paint/save; 100+ layers; 50+ adjustment layers; 32-bit HDR merge; 16-bit CMYK print proof
- [ ] Brush stroke latency measured at 100/500/2000 px brush on 8k canvas (plan tiers)
- [ ] Zoom/pan tile streaming at 0.1%–12800% without full-document transfer
- [ ] Background save/export while editing; cancel long filter/AI job; memory ceiling behaviour with clear error

## 35. Filter-by-Filter Verification (smart-filter + destructive, reference image)

- [ ] Average; Blur; Blur More; Box Blur; Gaussian Blur
- [ ] Lens Blur; Motion Blur; Radial Blur; Shape Blur; Smart Blur; Surface Blur
- [ ] Field Blur; Iris Blur; Tilt-Shift; Path Blur; Spin Blur
- [ ] Displace; Pinch; Polar Coordinates; Ripple; Shear
- [ ] Spherize; Twirl; Wave; ZigZag; Glass; Ocean Ripple
- [ ] Add Noise; Despeckle; Dust & Scratches; Median; Reduce Noise
- [ ] Colour Halftone; Crystallize; Facet; Fragment; Mezzotint; Mosaic; Pointillize
- [ ] Clouds; Difference Clouds; Fibers; Lens Flare; Lighting Effects; Flame; Picture Frame; Tree
- [ ] Sharpen; Sharpen Edges; Sharpen More; Smart Sharpen; Unsharp Mask
- [ ] Diffuse; Emboss; Extrude; Find Edges; Oil Paint; Solarize; Tiles; Trace Contour; Wind
- [ ] Custom; High Pass; HSB/HSL; Maximum; Minimum; Offset
- [ ] Coloured Pencil; Cutout; Dry Brush; Film Grain; Fresco; Neon Glow; Paint Daubs; Palette Knife
- [ ] Plastic Wrap; Poster Edges; Rough Pastels; Smudge Stick; Sponge; Underpainting; Watercolour
- [ ] Accented Edges; Angled Strokes; Crosshatch; Dark Strokes; Ink Outlines; Spatter; Sprayed Strokes; Sumi-e
- [ ] Bas Relief; Chalk & Charcoal; Charcoal; Chrome; Conté Crayon; Graphic Pen; Halftone Pattern; Note Paper
- [ ] Photocopy; Plaster; Reticulation; Stamp; Torn Edges; Water Paper
- [ ] Craquelure; Grain; Mosaic Tiles; Patchwork; Stained Glass; Texturizer
- [ ] Adaptive Wide Angle; Camera Raw Filter; Lens Correction; Liquify; Vanishing Point

## 36. Camera Raw Panel-by-Panel Verification

- [ ] Edit: Profile browser (Adobe Color/Monochrome/Landscape/Portrait/Vivid/Flat, camera matching, creative profiles, profile amount)
- [ ] Light: exposure/contrast/highlights/shadows/whites/blacks with histogram drag regions
- [ ] Colour: white balance presets + temperature/tint, vibrance/saturation, point colour (sample, hue/sat/lum shift, range)
- [ ] Effects: texture/clarity/dehaze, vignette (amount/midpoint/roundness/feather/highlights), grain (amount/size/roughness)
- [ ] Curve: parametric + point, per-channel RGB curves
- [ ] Colour Mixer: HSL sliders + point colour mixer for 8 colour ranges
- [ ] Colour Grading: wheels + sliders, luminance range, blending/balance
- [ ] Detail: sharpening + masking preview (Alt), luminance/colour noise reduction, AI denoise, raw enhance
- [ ] Optics: remove chromatic aberration, enable lens profile + profile picker, defringe purple/green amount+hue
- [ ] Geometry: upright modes, guided lines, distortion/vertical/horizontal/rotate/aspect/scale/offset, constrain crop
- [ ] Calibration: process version, shadow tint, primaries
- [ ] Masking: subject/sky/background/people/objects/brush/linear/radial/colour range/luminance range/depth, mask overlay modes, refine, intersect
- [ ] Heal: content-aware remove/heal/clone spots, visualise spots, opacity
- [ ] Crop: aspect presets, straighten, flip, overlay guides; Red-eye removal; Presets panel; Snapshots panel; filmstrip + sync; save/open/done flows

## 37. Scripting / Plugin API Surface

- [ ] Document object: layers, channels, paths, guides, artboards, colour profile, resolution, history states, layer comps, metadata
- [ ] Layer object: kind, bounds, opacity/fill, blend mode, masks, styles, smart object, text item, adjustment parameters
- [ ] Selection object: bounds, load/save, expand/contract/feather, fill/stroke/clear/copy/cut
- [ ] Channel/path objects: create, duplicate, delete, load as selection, fill/stroke path
- [ ] Application object: documents, preferences, fonts, presets, execute action, batch, open/save/export
- [ ] Events: document open/save/close, layer created, selection changed — script events manager bindings
- [ ] Plugin kinds: filter, file format, automation, panel — sandboxed, permissioned, versioned API, install/update/remove, crash isolation
- [ ] Generator/asset pipeline hooks (§1); droplet/batch preset API (§21)

## 38. Import Workflows

- [ ] Drag-drop from Finder/Explorer, file explorer panel, browser panel, clipboard, URL
- [ ] Place embedded/linked with transform-on-place, smart object creation, replace contents
- [ ] Load files into stack; load files into Photoshop layers equivalent; import video frames to layers
- [ ] Scanner/camera import status (WIA/TWAIN equivalent via Tauri or documented status)
- [ ] PDF/EPS/SVG placement rasterisation size/anti-alias options; Illustrator clipboard paste options
- [ ] Screenshot/paste from clipboard with profile assumption dialog

## 39. Error, Empty & Edge States

- [ ] Corrupt/truncated PSD, unsupported feature, missing linked file, missing font, profile mismatch — actionable dialogs, document still opens where possible
- [ ] Disk full / scratch full during save/filter; server GPU job failure with retry; network drop mid-edit with queued ops
- [ ] Empty document, single background layer, locked layer edit attempt, selection empty operations, filter on empty layer
- [ ] Extremely large brush, 1-px document, fully transparent document, 32-bit negative values, CMYK 400% ink
- [ ] Undo past beginning, redo after new edit, history purge then history brush
- [ ] Concurrent edit conflict (collaboration) surfacing with resolution choices

## 40. Print & Prepress Verification

- [ ] Print preview matches proof; separations preview per ink; overprint preview
- [ ] Trap dialog (CMYK width); total ink limit check; rich black handling
- [ ] Halftone screen dialog (frequency/angle/shape per channel) for bitmap/separations
- [ ] PDF/X export with output intent; press-ready PDF validation report
- [ ] Spot colour plates in PDF/separations; registration/crop marks in print + PDF

## 41. Additional Detail Verification

### Type & shapes
- [ ] Variable font axes animate in preview; colour font glyphs in type + glyphs panel
- [ ] Text on path start/end handles, path text flip, baseline alignment options
- [ ] Paragraph composer vs single-line composer line breaking; hyphenation zone/limits/capitalised words
- [ ] Justification word/letter/glyph spacing min/desired/max; auto leading %; superscript/subscript size+position prefs
- [ ] Live shape corner radius drag on canvas; polygon star ratio drag; shape stroke dash editor
- [ ] Copy shape as SVG; copy CSS for shape/type/layer style; paste SVG as shape/smart object/path/pixels

### Colour & tone
- [ ] Colour Table dialog for indexed images (edit palette, load/save .act, sort by hue/luminance/popularity)
- [ ] Duotone curves + ink overprint colours; monotone/tritone/quadtone presets (.ado)
- [ ] Custom CMYK ink setup + separation setup save/load; gray/spot dot gain curves
- [ ] 32-bit exposure preview slider + HDR histogram; negative/infinite float handling in filters — PLAN 27 evidence: negative float values survive filters/compositor (invert below black, unclamped kernels); remains: exposure preview slider + HDR histogram UI, infinite/NaN float handling
- [ ] Proof presets: working CMYK, legacy Macintosh/Windows RGB, monitor RGB, internet standard sRGB, colour blindness simulations
- [ ] Assign vs convert on open for RGB/CMYK/gray independently; profile policy exceptions remembered

### Layers & compositing
- [ ] Layer bounds vs canvas: move layer fully off-canvas and back; reveal all; trim to layer
- [ ] Adjustment layer clipped to group; fill layer pattern phase/origin; gradient fill dither banding check
- [ ] Smart object nested smart objects; smart object transform + smart filter stack order; linked smart object auto-update on source change
- [ ] Layer comp position/appearance capture with artboards; comp apply partial warnings
- [ ] Frame layer image replacement keeping crop; frame stroke/fill in properties
- [ ] Background layer conversions; locked background paint restrictions with unlock prompt

### Painting & retouch
- [ ] Brush angle/roundness HUD; brush resize/hardness HUD drag; colour HUD picker wheel + strip
- [ ] Symmetry path transform + mandala segment editing; symmetry with clone/healing tools status
- [ ] Mixer brush canvas load/clean; wet paint smearing across layers sample-all
- [ ] Clone source overlay transform (scale/rotate/flip) + clipped/auto-hide
- [ ] Healing diffusion slider effect at edges; patch content-aware structure/colour extremes
- [ ] Content-aware fill sampling brush on overlay; rotation/scale/mirror adaptation verification

### Collaboration, cloud, accessibility, i18n
- [ ] Comment pins move with layer transform; resolved comments filter; @mention notification delivery
- [ ] Co-edit presence: remote selection outlines, layer lock indicators, follow mode
- [ ] Version history restore creates new version; named versions; version compare visual diff
- [ ] Screen reader: tool announcements, layer navigation, slider values, dialog focus order
- [ ] Keyboard-only: complete edit task (open, select, adjust, export) without pointer
- [ ] EN/CS/SK: full UI string coverage report, no untranslated fallback in shipped strings, locale dates/numbers in dialogs
- [ ] CS/SK keyboard layout tool shortcuts; diacritics input in type/rename/search fields
- [ ] High-contrast + reduced-motion + UI scale 100–200% without clipped panels

### Performance & reliability
- [ ] Cold panel open from idle-prefetched chunk; document open progressive tile render
- [ ] Autosave does not block painting; background export progress + completion toast
- [ ] Server restart mid-session: document recovered from journal, client reconnects
- [ ] Operation log replay reproduces document byte-identical composite (determinism check)
- [ ] Memory ceiling: graceful tile eviction, clear error before OOM, scratch usage readout accurate

## 42. Interactive Surfaces & Session Verification

- [ ] Variable font axes animate in preview; named instances interpolate
- [ ] Colour font glyph layers resolve against palette with foreground fallback
- [ ] Mixer brush load/clean/load-after-stroke; wet paint smearing sample-all
- [ ] Content-aware sampling brush include/exclude mask; adaptation transform
- [ ] Brush HUD drag resize/hardness live readout
- [ ] Co-edit presence: remote selections, layer locks with expiry, follow mode
- [ ] Comment filters unresolved/mine/mentions with counts
- [ ] Version restore appends new version, history preserved
- [ ] Screen reader announcements EN/CS/SK: tool, layer, slider, dialog
- [ ] Keyboard-only open/select/adjust/export task, no pointer-only step
- [ ] Dialog focus trap with initial + return focus
- [ ] Autosave coalescing never blocks painting; background export progress + toast
- [ ] Server restart journal replay + reconnect backoff
- [ ] Progressive centre-out tile render, mip-first passes

## 43. Metadata & File Info Verification

- [ ] File Info basic/IPTC/EXIF/GPS/origin/advanced XMP/raw data tabs
- [ ] Title/author/description/keywords/copyright status/URL editing; XMP sidecar for RAW
- [ ] Contact info (email/phone/address/city/postal/country) in Iptc4xmpCore
- [ ] EXIF camera make/model/lens, exposure, f-number, ISO, focal length
- [ ] GPS latitude/longitude/altitude with hemisphere signs
- [ ] IPTC IIM datasets incl. keywords, headline, credit, caption
- [ ] JPEG APP1 XMP+EXIF and PNG iTXt/tEXt embedding round-trip
- [ ] Metadata strip leaves image data byte-identical
- [ ] Export metadata policy none/copyright/contact/all (Export As + Save for Web)
- [ ] Metadata templates apply/merge with keyword append/replace
- [ ] Edit log session/detailed in File Info history
- [ ] Provenance manifest hash chain; C2PA signing status

## 44. Colour Management & ICC Verification

- [ ] Binary ICC v2 matrix profiles (sRGB/Adobe RGB/ProPhoto/Display P3) build + parse
- [ ] JPEG APP2 ICC_PROFILE chunked embed/extract; strip byte-identical
- [ ] PNG iCCP embed/extract with CRC; strip byte-identical
- [ ] Assign vs convert through PCS; values vs appearance
- [ ] Profile-mismatch policy RGB/CMYK/gray + remembered exceptions
- [ ] Rendering intents perceptual/relative/saturation/absolute + black-point compensation
- [ ] Proof presets: working CMYK, legacy Mac/Windows RGB, monitor RGB, internet sRGB
- [ ] Colour-blindness proof simulations (deuteranopia/protanopia/tritanopia)
- [ ] Gamut warning statistics against target space
- [ ] XYZ/Lab conversion + ΔE reference checks
- [ ] LUT (A2B/B2A) profile reporting; CMYK output profile status
- [ ] Export JPEG/PNG/PSD/TIFF/WebP/AVIF with embedded ICC from the panel — PLAN 27 evidence: colour panel format+space export and formats-panel embed toggle/space, round-trip profile parse with sharp/libvips and ffmpeg decode cross-checks; compound box stays unchecked until every §44 clause verifies

## 45. Selection & Masking Verification

- [ ] Add / subtract / intersect / xor selection algebra over partial alpha
- [ ] Feather selection gaussian edge falloff; coverage preserved
- [ ] Expand / contract selection by whole pixels (Modify family)
- [ ] Smooth selection majority filter rounds spikes/notches
- [ ] Refine edge radius, smart radius, contrast, shift edge
- [ ] Decontaminate colours unmultiply against background
- [ ] Colour Range sampled colours, fuzziness, localized clusters, skin tones
- [ ] Focus Area in-focus gradient-energy selection
- [ ] Calculations / Apply Image channel maths with scale, offset, invert, mask
- [ ] Save / load selection as alpha channel; coverage/bounds/centroid/histogram
- [ ] Marching ants 50% contour with dash phase
- [ ] Layer-mask density/feather + quick-mask overlay (masked/selected areas)

## 46. Layers & Compositing Verification

- [ ] All 27 layer blend modes with PDF formulae; behind/clear paint modes
- [ ] Porter-Duff source-over with partial alpha both sides
- [ ] Opacity vs fill opacity separation (styles keep layer opacity)
- [ ] Dissolve deterministic dither; Behind/Clear semantics
- [ ] Clipping masks and consecutive clipping chains share base alpha
- [ ] Groups pass-through vs isolated blending
- [ ] Adjustment layer scoping (clipped affects base only)
- [ ] Flatten / merge visible / merge down equivalence
- [ ] Blend If split sliders this/underlying, luminance + channels
- [ ] Channel restrictions blend into R/G/B subsets
- [ ] Knockout shallow/deep punches to backdrop/background
- [ ] Live document layer-stack report with composite statistics

## 47. Transform & Warp Verification

- [ ] Affine compose / invert / apply; singular matrices refused
- [ ] Reference point 9-point anchor + custom; anchor fixed under scale/rotate/skew
- [ ] Numeric W/H %, angle, skew readout from composed matrix
- [ ] Nearest / bilinear / bicubic resampling kernels (Preserve Details partial)
- [ ] Flip horizontal/vertical and 90° rotations lossless
- [ ] Perspective / distort quad homography, corners land on targets
- [ ] Warp presets arc/arch/bulge/flag/wave/fish/inflate/squeeze/twist/cylinder with bend %
- [ ] Puppet warp pins with falloff; fixed pins hold (IDW partial, not ARAP)
- [ ] Content-aware scale seam carving with protected mask
- [ ] Repeat transform / step-and-repeat with offset accumulation
- [ ] Transformed bounds for crop-to-content and reveal-all
- [ ] Live document warp preview with coverage delta

## 48. Type & Shape Verification

- [ ] Point vs paragraph type wrap from measured widths; overflow split by box height
- [ ] Tracking, leading, baseline shift, caps, horizontal/vertical scale maths
- [ ] Alignment anchors, indents, space before/after, justify word-spacing
- [ ] Hyphenation split points + justification limits (dictionary partial)
- [ ] Type on a path arc-length placement, flip, start/end, baseline shift
- [ ] Warp Text arc/arch/bulge/flag/wave/fish/rise/squeeze/twist, bend + distortion
- [ ] Live shape outlines: per-corner radii, polygon, star, line arrowheads
- [ ] Live resize radius linking/clamping, pixel snapping, align edges
- [ ] Stroke dash segmentation with offset; align inside/centre/outside
- [ ] Path operations combine/subtract/intersect/exclude (grid coverage partial)
- [ ] Frame fit cover/contain/fill with scale, offset and crop
- [ ] Copy shape as SVG/CSS; live shape + warped-text preview

## 49. Painting & Brush Verification

- [ ] Tip profile hardness/roundness/angle/flip; pencil hard edge; wet edges
- [ ] Dab spacing % of diameter along stroke, segment carry
- [ ] Shape dynamics size/angle/roundness jitter + control + minimums (seeded partial)
- [ ] Scattering both axes, count + count jitter (seeded partial)
- [ ] Texture modes/depth/invert + dual brush combine (tip assets partial)
- [ ] Colour dynamics fg/bg + hue/saturation/brightness/purity jitter
- [ ] Transfer opacity/flow jitter; airbrush build-up to opacity cap
- [ ] Smoothing pulled-string, catch-up on end, zoom-adjusted radius
- [ ] Symmetry vertical/horizontal/dual/diagonal/parallel/radial/mandala/spiral/wavy
- [ ] Mixer brush wet/load/mix/flow reservoir, clean/load (per-bristle partial)
- [ ] Eraser brush/pencil/block; bucket/magic tolerance flood (fringe partial)
- [ ] Gradient types + stops/midpoint/reverse; pattern tile wrap; symmetry stroke preview

## 50. Adjustments & Tone Verification

- [ ] Brightness/Contrast modern + legacy formulas (legacy constants partial)
- [ ] Levels input/output/gamma per channel, auto clip %, eyedropper solve, histogram
- [ ] Curves monotone point curve + presets, draw smoothing, pencil-to-points
- [x] Exposure/offset/gamma HDR float headroom (32-bit) — verified 2026-12-30 (PLAN 27): headroom preserved in engine (`exposureValue(200,+1EV)=400`), float adjustment-layer composite and float TIFF export; `image-adjustments` + `image-depth` tests
- [ ] Hue/Saturation master + per-range overlap, colourize; vibrance vs saturation
- [ ] Colour Balance shadows/midtones/highlights, preserve luminosity
- [ ] Black & White per-colour mix/tint/preset filters; Photo Filter density (mix model partial)
- [ ] Channel Mixer matrix/constant/monochrome; Selective Colour relative/absolute; Colour Lookup trilinear (LUT parsing partial)
- [ ] Invert; Posterize; Threshold; Gradient Map stops/reverse
- [ ] Shadows/Highlights amount/tone/radius/colour/midtone/clip; HDR Toning methods incl. curve + local adaptation — PLAN 27: both run on the float master unclamped with radius-blurred luminance masks/base, save defaults persists per-account and seeds new layers; remains: Photoshop-exact fidelity
- [ ] Match Colour stats/intensity/fade/neutralize, Replace Colour fuzziness, Equalize CDF, Auto Tone/Contrast/Colour, Variations, Desaturate
- [ ] Apply Image/Calculations channel/invert/blend/opacity/mask/preserve transparency; adjustment-layer clip/mask/blend/opacity mix; split test-chart preview

## 51. Retouching & Repair Verification

- [ ] Spot Healing proximity match annulus, create-texture mean/std synthesis, content-aware border-continuity scoring (PatchMatch partial)
- [ ] Healing Brush aligned/fixed source tracking, two-band diffusion texture over destination colour (Poisson partial)
- [ ] Patch source/destination direction, transparent texture-only, structure/colour adaptation
- [ ] Content-Aware Move hole fill + placement, Extend keeps original, structure/colour adaptation
- [ ] Content-Aware Fill sampling modes, colour adaptation, rotation/scale/mirror candidates, output targets
- [ ] Clone Stamp aligned mapping, sample modes + ignore adjustment layers, clone-source offset/scale/rotation/flip, overlay opacity/blend
- [ ] Red Eye red-dominance detection, pupil size + darken amount
- [ ] Blur strength, Sharpen unsharp + protect detail, Smudge carry + finger painting
- [ ] Dodge/Burn shadows/midtones/highlights weights, exposure, protect tones, airbrush build-up
- [ ] Sponge saturate/desaturate flow, vibrance weighting toggle
- [ ] Dust & Scratches radius/threshold median, Despeckle edge-preserving, Reduce Noise strength/detail
- [ ] Sample-all-layers composite, output current/new/duplicate, remove-after-each-stroke state; synthetic-scene preview (AI remove/generative status-only §17)

## 52. History, Undo & Snapshots Verification

- [ ] State list with labels, current-state indicator, click-to-revert jump clamped to depth
- [ ] Undo/Redo toggle vs step backward/forward; undo past beginning and empty redo no-op
- [ ] History states preference cap + oldest-first eviction (200 full-record cap partial vs 1–1000)
- [ ] Non-linear history keeps redo branch after new edit; linear clears it
- [ ] Layer visibility changes undoable toggle records/skips state
- [ ] Snapshots full/merged/current-layer, rename/delete/restore, brush-source flag, cap
- [ ] Auto-create first snapshot once on first edit; snapshot on save trigger
- [ ] New document from snapshot/state and duplicate state with seeded edit log
- [ ] History brush source snapshot/state/purged refusal, opacity/flow blend; art-history style/area/tolerance dab plan
- [ ] Purge clears past+future, keeps snapshots/present, memory reclaim estimate (allocator partial)
- [ ] Edit log session/detailed formats, file/metadata targets, entry cap
- [ ] History persistence round-trip, legacy bare-entry normalisation, corrupt fallback (cross-device sync partial)

## 53. Filters Verification

- [ ] Average/Box/Gaussian/Blur More kernels, radius clamp, edge-clamp sampling
- [ ] Motion/Radial spin-zoom/Surface-Smart bilateral (Lens/Shape partial)
- [ ] Pinch/Spherize/Twirl/Ripple/ZigZag/Polar/Shear/Wave remaps (Displace/Glass partial)
- [ ] Add Noise gaussian/uniform/monochromatic seeded, Median, Dust threshold (Reduce Noise partial)
- [ ] Mosaic/Crystallize/Pointillize/Colour Halftone (Facet/Fragment/Mezzotint partial)
- [ ] Clouds/Difference Clouds seeded fBm, Fibers, Lens Flare (Lighting/Tree/Flame partial)
- [ ] Sharpen/Edges/More, Unsharp amount/radius/threshold (Smart Sharpen partial)
- [ ] Emboss/Find Edges/Solarize/Diffuse/Tiles/Wind/Trace Contour (Extrude/Oil Paint partial)
- [ ] Custom 5x5 scale/offset, High Pass, Maximum/Minimum, Offset modes, HSB/HSL split
- [ ] Gallery artistic/brush/sketch/texture catalogue coverage + representatives (rest partial)
- [ ] Smart filter stack add/reorder/delete, blend/opacity, mask density, Fade, Last Filter repeat
- [ ] Live availability matrix by mode/depth with reasons + composite preview statistics
