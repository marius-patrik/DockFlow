# Photoshop-Parity Raster Image Editor — Plan + Contract <!-- req:photoshop-editor-0001 -->

Preserved contract detail (former plan: photoshop-editor.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:photoshop-editor-0002 -->

Status: **slice 24 landed** (2026-12-27): error, empty & edge states §39 — 23-case catalogue, PSD truncation diagnosis + salvage ladder, document health from real pixels, guards/history/resource/conflict decision engines, probes 23/23; panel Error, empty & edge states section, 6 new `image.*` auto-MCP (329 tools); verified unit tests 9/9 + `.dev/scripts/image-smoke.ts`. Slice 23 landed (2026-12-27): import workflows §38 — 15-source catalogue, place embedded/linked + Replace Contents, load-into-stack, video frames, URL/clipboard profile policy, PDF/SVG rasterisation, EPS/scanner honest status, probes 12/12; panel Import & place section, 9 new `image.*` auto-MCP (323 tools); verified unit tests 10/10 + `.dev/scripts/image-smoke.ts`. Slice 22 landed (2026-12-27): scripting/plugin API §37 — object-model catalogue, expanded sandbox, plugin permissions/lifecycle, probes 12/12. Slice 21 landed (2026-12-27): Camera Raw panel-by-panel verification §36 — 14-panel catalogue as data with controls mapped to RawSettings paths (honest status: camera-matching/creative profiles, lens-database breadth, filmstrip/sync), engine gaps closed (point colour, AI subject/sky/background/people/objects + depth-range masks, heal remove/heal/clone spots, red-eye, fractional crop/straighten/flip, lens-profile picker, guided-upright lines, AI denoise/raw enhance), reference-photo verification 14/14 with directional evidence; panel Camera Raw panels & verification section, 4 new `image.*` auto-MCP; verified unit tests 11/11 + `.dev/scripts/image-smoke.ts`. Honest scope: deterministic classical AI/depth engines, compound boxes stay unchecked. Slice 20 landed (2026-12-27): filter-by-filter verification §35 — 115-filter catalogue as data, 68 gallery filters implemented (Blur Gallery, missing Distort/Pixelate/Render/Stylize/Other, Artistic/Brush Strokes/Sketch/Texture families, workspace one-shot forms), every filter verified on a deterministic reference image destructive + smart@50% + masked + determinism + alpha (115/115 pass); panel Filter gallery & verification section, 3 new `image.*` auto-MCP; verified unit tests 8/8 + `.dev/scripts/image-smoke.ts`. Honest scope: artistic/sketch/texture are deterministic approximations, not pixel-identical Adobe output; compound boxes stay unchecked. Slice 19 landed (2026-12-27): verification matrices §34 — blend modes vs independent reference formulas (30 verified incl. Behind/Clear/Dissolve + 8/16/32-bit paths; group isolation/knockout/Blend If status), 23 adjustment types with reference cases (9 missing adjustments implemented: colour lookup, selective colour, shadows/highlights, HDR toning, desaturate, match/replace colour, equalize, variations), export matrix 18 formats (10 real encodes verified by magic bytes, 8 status), panel inventory 40 panels with persistence round-trip, document-size tiers + composite latency probe; matrix caught and fixed vivid/linear/pin-light scaling, soft-light PDF formula, Behind alpha; `packages/client/src/lib/image-verification.ts` + `packages/server/src/image-verification.ts`, panel Verification matrices section, 2 new `image.*` auto-MCP; verified unit tests 9/9 + matrices 113 pass/0 fail/12 status + `.dev/scripts/image-smoke.ts`. Honest scope: compound boxes stay unchecked; ICC embedding, HEIC/JXL/EXR/HDR/PSB/EPS export and tile streaming remain status. Slice 18 landed (2026-12-27): tool inventory verification §33 — 73 tools as data (21 groups, shortcut, §30 options link, backing procedures, canvas/section/status surface) each with an executable probe (masks, flood, dabs, gradient, pen ops, shapes, view transforms, toolbar state); `verifyToolInventory` per-tool evidence; `packages/client/src/lib/image-tools.ts`, panel Tool inventory & verification section, 3 new `image.*` auto-MCP; verified unit tests 10/10 + `.dev/scripts/image-smoke.ts`. Honest scope: probes verify core behaviour maths; canvas-gesture parity + 3D material tools remain; compound boxes stay unchecked. Slice 17 landed (2026-12-27): presets & content libraries §32 — built-in sets for all 15 preset types as engine payloads (brush general/dry/wet/special-effects/legacy, swatches, gradients, patterns, styles, shapes, tool presets, actions, workspaces, contours, colour lookup, camera raw, skies, artboard/device, new-document), user library groups/folders + drag reorder + load/append/replace/reset, cross-type search, four thumbnail sizes, apply plans, JSON preset-file export/import (Adobe-binary status-only), per-account persistence + localStorage mirror, procedural sample images opening as documents, in-app tutorials; `packages/client/src/lib/image-presets.ts` + `packages/server/src/image-presets.ts`, panel Presets & content libraries section, 8 new `image.*` auto-MCP; verified unit tests 12/12 + `.dev/scripts/image-smoke.ts`. Honest scope: user presets persist in the per-account server file + panel localStorage mirror (Postgres sync remains); compound boxes stay unchecked. Slice 16 landed (2026-12-27): options bar & dialogs §30/§31 — every tool's options bar as data (60+ tools: move auto-select/align/distribute, selection operations, crop ratio presets/W/H/resolution/straighten/overlay/shield, frame, eyedropper/sampler/ruler/note/count, healing/clone source/aligned/sample/diffusion, brush family preset/size/hardness/opacity/flow/smoothing/angle/symmetry/pressure toggles, erasers, gradient/bucket/blur/dodge, pen/shape/path-selection, type, hand/rotate/zoom, slice dimensions, 3D status), options persist per tool across documents/sessions (per-account `_tool-options.json`, non-default diff only), reset tool/all; behaviour maths (selection mask combine, crop rect, straighten angle, brush pressure dynamics, stroke smoothing, symmetry points, align/distribute, zoom fit/fill/100%/print-size, slice rect); dialog/workspace catalogue (50+ dialogs + Select-and-Mask/Content-Aware/Liquify/Vanishing-Point/Lens/Adaptive-Wide-Angle/Perspective-Warp/Puppet-Warp/Camera-Raw/Neural/Filter-Gallery/Blur-Gallery/Lighting/HDR/Photomerge/Sky workspaces, fields + preview + honest available/status), dialog session state machine (edit/dirty/reset/commit/cancel), Image Size live file-size estimate, Preset Manager (load/append/replace/reset/rename/delete per type, per-account `_presets.json`), missing fonts/links/profile-mismatch batch resolution plan; `packages/client/src/lib/image-options.ts` + `packages/server/src/image-options.ts`, panel Options bar & dialogs section, 10 new `image.*` auto-MCP; verified unit tests + `.dev/scripts/image-smoke.ts`. Honest scope: options are the catalogue + persistence + behaviour engines — canvas tool wiring consumes them incrementally; plug-in manager is stated status (declarative/sandboxed plugins only); compound boxes stay unchecked until every clause verifies. Slice 15 landed (2026-12-27): core engine, menus & shortcuts §27/§28/§29 — tile/mip engine (dirty tiles + checksums, tile/mip render), PSB limits, layer bounds beyond canvas, compositing order spec, gamma-correct blending + Bayer dither + 8/16/32-bit precision paths, non-destructive audit, deterministic checksum (versioned engine), operation journal + recovery, background export queue with cancel + per-document isolation, complete menu catalogue (200+ items, available/status, search, customisation), default shortcut set (rebindable, tool cycling, number-key opacity, blend letters, macOS Cmd mapping, shell conflicts); `packages/client/src/lib/image-engine.ts` + `packages/server/src/image-engine.ts`, panel Engine section, 18 new `image.*` auto-MCP; verified unit tests 15/15 + `.dev/scripts/image-smoke.ts`. Honest scope: client WebGPU tile cache, persistent journal/jobs and native 3D/Bridge/Digimarc/WIA remain status. Slice 14 landed (2026-12-27): accessibility, i18n & formats §25/§26 — per-account accessibility preferences (high contrast + AAA palette, UI/panel text scale, cursor size/precise, reduced motion system/on/off, focus-ring width, layer/tool announcements, colour-blind proof, EN/CS/SK locale, RTL mirroring plan), keyboard-operation catalogue (60+ localised commands) + focus region cycling, screen-reader document/layer descriptions with document+layer alt text editing and aria-live announcements, WCAG contrast checker, Intl locale number/date/byte formatting + CS/SK diacritics sample + localised rich tooltips with stated fallback, 44-entry format registry with honest read/write/status per format (PSD/PSB/TIFF/PNG/JPEG/WebP/AVIF/HEIC/JXL/GIF/PDF/SVG/EPS/DCS/EXR/HDR/Cineon/JP2/RAW/BMP/TGA/ICO/PCX/PNM/SGI/IFF/WBMP/DICOM/FITS + preset formats), magic-byte detection, real codecs for BMP (24/32-bit), TGA (raw+RLE), PBM/PGM/PPM/PAM (binary+ASCII), ICO (PNG-embedded), WBMP, ACO/ASE swatches (diacritics names) and .cube 3D LUTs (parse/serialise/generate/apply as layer), PSD/PSB fidelity report (30k limit guidance, per-feature preserved/partial/flattened/status), clipboard + drag-drop plans, copy-layer-to-document; `packages/client/src/lib/image-access-formats.ts` + `packages/server/src/image-formats.ts`, panel Accessibility & formats section, 24 new `image.*` auto-MCP; verified unit tests 15/15 + `.dev/scripts/image-smoke.ts`. Honest scope: HEIC/JXL/EXR/HDR/PSB and Adobe-binary preset formats (.abr/.grd/.pat/.tpl/.csh) are status-only pending decoder/dependency decisions, clipboard PNG carries alpha without ICC, compound boxes stay unchecked until every clause verifies. Slice 13 landed (2026-12-27): collaboration, cloud & sharing §24 — cloud document record per image document (owner's first visit registers it; shared documents open/edit through the existing `image.*` procedures with role enforcement: viewer read, commenter comment, editor edit, owner share/delete; document + history resolve to the owner's store), invite to edit/view/comment by email with expiry + accept/decline/revoke + shared-with-me list, share-for-review links (32-byte token shown once, SHA-256 hash stored, expiry/revocation/redeem count; redemption binds the signed-in account as commenter/viewer), comment pins (normalised coordinates drawn on the canvas overlay, replies, @mentions, resolve/reopen/delete, unresolved counts, offline-queued comments in localStorage), presence heartbeat with cursor/selection/layer + TTL and an exclusive expiring edit lock, cloud version history (labelled snapshots with content checksum, restore/delete, capped), sync status matrix + offline mode + coalescing offline op queue with flush, shared libraries/presets + team workspace summary, document-font extraction with server font-library activation status, local procedural stock catalogue (12 royalty-free assets, diacritics-folded search, watermarked preview/placed layer until licensed, license records + re-renders placed layers clean), web/mobile companion responsive status; state file-backed per document (`data/image-collab/<documentId>.json` + version snapshots), `packages/client/src/lib/image-collaboration.ts` pure logic + `packages/server/src/image-collaboration.ts`, panel Collaboration & cloud section, 33 new `image.*` procedures auto-MCP; verified unit tests 10/10 + `.dev/scripts/image-smoke.ts` end-to-end multi-account flow (invite→accept→shared edit, viewer edit/comment refused, link redeem→comment→resolve, presence/lock, version save/restore, offline queue, library, stock place/license). Honest scope: share-link redemption requires a signed-in Dockflow account (no anonymous guest access), co-editing is presence + lock + shared-document editing (no OT/CRDT live cursors), stock is a local procedural catalogue (not Adobe Stock), font activation covers the server font library only. Slice 12 landed (2026-12-27): workspace + preferences + performance §22/§23/§25 — seven built-in workspaces (Essentials/3D/Graphic and Web/Motion/Painting/Photography/Typography) over a 39-panel catalogue, custom workspace save/delete/reset, built-in panel-visibility overrides, lock/presentation/touch flags, menu customisation (hide + colour), shortcut sets with conflict detection + `.kys` export/import + summary, full preferences model (15 categories: general/interface/workspace/tools/history-cache/file-handling/performance/cursors/transparency-gamut/units-rulers/guides-grid-slices/plugins/type/3D/technology-previews; defaults, clamping, diff-from-defaults, per-category/all reset), performance readout (host memory budget, document/history working set, cache pyramid, scratch estimate, efficiency %, GPU/CPU status), units conversion + ruler ticks, transparency grid sizes, colour-blind proof simulation (protanopia/deuteranopia/tritanopia/achromatopsia), home screen (recent documents + tutorials); state persisted per account (`_workspace.json` beside image documents, excluded from document list); `packages/client/src/lib/image-workspace.ts` pure logic + `packages/server/src/image-workspace.ts`, panel Workspace & preferences section, `image.workspace*/preferences*/performanceReadout/homeScreen/convertUnits/rulerTicks/simulateColourVision` auto-MCP; verified unit tests 8/8 + `.dev/scripts/image-smoke.ts`. Honest scope: Dockflow shell profiles/theme vars/keybindings remain the outer customisation layer; panel docking/floating and Adobe-binary `.kys` remain. Slice 11 landed (2026-12-27): automation §21 — action sets (steps with enable/modal, function key/colour, conditional actions resolved against document summary, stop/menu-item/insert-path/layer steps, playback modes accelerated/step-by-step/pause, button mode, sample Default Actions, `.atn` export/import + JSON), batch + Image Processor (multi-format JPEG/PSD/TIFF/PNG/WebP, resize-to-fit, sRGB, naming tokens + serial, dedupe, per-file error log), droplet presets, sandboxed JavaScript scripting (node:vm, no host objects, document object model recording declarative ops) + script-events manager, declarative plugin manifests (filter/file-format/automation/panel, validated, marketplace status local), contact sheet / picture package / PDF presentation; `packages/client/src/lib/image-automation.ts` pure logic + `packages/server/src/image-automation.ts`, panel Actions & automation section, `image.*` auto-MCP; verified unit tests 8/8 + `.dev/scripts/image-smoke.ts`. Honest scope: `.atn` is the Dockflow container (header+JSON), not Adobe binary; plugins are declarative/sandboxed, no arbitrary native/UXP code; batch sources are open documents (folder source via droplet ids). Slice 10 landed (2026-12-27): long tail §20/§21 — frame animation (create/from-layers, add/duplicate/delete/reorder/reverse frames, per-frame delay, tween position/opacity/effects, optimise, flatten frames into layers, work area, onion skins, playhead preview/apply), video timeline (clips from layers, import video footage via ffprobe+poster frame, replace/interpret footage fps+alpha, trim head/tail, split at playhead, lift/extract, keyframes opacity/position/style/mask/filter with hold/linear + navigation, audio track volume/fades/mute), animated GIF export (delay/loop/dither/disposal plan) and render-video MP4 H.264/WebM VP9 via system ffmpeg (fps/size/range/alpha, audio mux), normal-map generation + heightfield OBJ (mesh from depth map), variables (visibility/text/pixel replacement) + data sets (CSV import/validate/apply/export as files), cinemagraph animated/frozen layer plan; `packages/client/src/lib/image-timeline.ts` pure logic + `packages/server/src/image-timeline.ts`, panel Timeline & variables section, `image.*` auto-MCP; verified unit tests + `.dev/scripts/image-smoke.ts`. Honest scope: imported footage renders its poster frame + keyframed layer (source-frame re-extraction on replace; full motion compositing of source frames remains), 3D workspace itself lives in the 3D Model panel (normal/heightfield bridge here), style/mask/filter keyframes stored+reported with opacity/position rendering. Slice 9 landed (2026-12-27): analysis + measurement + history — labelled history states/jump/options/purge, snapshots (full/merged/layer/restore/document-from), history + art-history brush, edit log, measurement scale + distance/angle/polygon/selection measurement log with CSV export, colour samplers, count groups, full stack modes (variance/skewness/kurtosis/entropy), DICOM window/level + FITS stretch transforms; `packages/client/src/lib/image-analysis.ts` pure logic + `packages/server/src/image-analysis.ts`, panel History & analysis section, `image.*` auto-MCP; verified unit tests + `.dev/scripts/image-smoke.ts`. DICOM/FITS file decode (16-bit) remains. Slice 8 landed (2026-12-27): AI — segmentation (subject/sky/background/people/landscape/object) as mask selections, remove background, sky replacement (presets/custom/foreground lighting), 14 neural-filter equivalents, generative fill/remove/expand with variations on generative layers, upscale 2-4x, model registry + prompt guardrail/history, provenance hash chain + PNG content-credentials embed/verify; `image-ai.ts`, `image.ai*` auto-MCP, panel AI section; verified `.dev/scripts/image-smoke.ts`. Engines are deterministic classical-CV/procedural over sharp (no new deps); hosted/ONNX model quality remains the maintainer's dependency decision behind the same API. Slice 7 landed (2026-12-27): Camera Raw + HDR + panorama — non-destructive develop (source PNG + settings/masks on layer, re-render on edit): profiles (color/mono/landscape/portrait/vivid/flat + amount), white balance presets + Kelvin/tint, exposure/contrast/highlights/shadows/whites/blacks, texture/clarity/dehaze, vibrance/saturation, parametric + point curves (RGB + per-channel), colour mixer (8 ranges), colour grading wheels + blending/balance, detail (sharpen amount/radius/detail/masking, luminance/colour NR), optics (CA channel shift, defringe purple/green, lens distortion, vignette correction), geometry (upright fields, distortion, vertical/horizontal, rotate/scale/aspect/offset, constrain crop), effects (grain seeded, vignette midpoint/roundness/feather/highlights), calibration (shadow tint, primary hue), local masks (linear/radial/brush/colour-range/luminance-range, add/subtract/intersect, invert/feather, per-mask settings), presets (8 built-in + user), snapshots, XMP sidecar export/import, clipping stats, DNG/TIFF RAW open via sharp (proprietary RAW demosaicing awaits decoder dependency decision); Merge to HDR (integer-shift align, deghost, exposure-weighted radiance, toning exposure/gamma/detail/shadow/highlight/vibrance, 32-bit doc field), Photomerge (auto/perspective/cylindrical/spherical/collage/reposition, overlap align, feather blend, vignette removal, content-aware fill transparent), focus stacking (Laplacian sharpness blend + align), stack statistics (mean/median/min/max/stddev/range/sum); `image-raw.ts`/`image-raw-presets.ts`/`image-merge.ts`, `image.raw*`/`mergeHdr`/`photomerge`/`focusStack`/`stackStatistics` auto-MCP; verified `.dev/scripts/image-smoke.ts`. AI masks (subject/sky/people), lens-profile database, guided upright lines, true 32-bit float pipeline remain. Slice 6 landed (2026-12-27): type + shapes + paths + frames — type layers (point/paragraph HarfBuzz-measured wrap, align/justify, caps, vertical, warp arc/arch textPath + transform warps, OpenType tags), shape layers (rect/rounded/ellipse/polygon/star/line/custom path, gradient fill, stroke dash/align, rotation), frame layers (placeholder + placed image cover/contain/fill clipped), saved work paths (stroke/fill, path↔selection), fonts/glyphs via shared Vector engine; parameters on layer + server-rendered PNG cache in `image-type-shape.ts`, `image.*` auto-MCP; verified `.dev/scripts/image-smoke.ts`. Type-on-path/styles/variable axes/custom-shape library/path booleans/pen-tool editing remain. Slice 5 landed (2026-12-27): colour + print — modes (RGB/gray/CMYK/Lab/indexed/duotone/bitmap/multichannel), assign/convert working spaces (sRGB/Adobe RGB/ProPhoto/Display P3, 4 intents), CMYK proof + gamut warning, histogram, separations + ink limits, Save for Web, print PDF with marks, actions + batch export, all in `image-color.ts`, `image.*` auto-MCP; verified `.dev/scripts/image-smoke.ts`. Binary ICC/true 16-32-bit pipeline/spot channels/PDF-X validation remain. Slice 4 landed (2026-12-27): retouch tools (clone/heal/spot-heal/blur/sharpen/smudge/dodge/burn/sponge/red-eye/liquify strokes), patch + diffusion content-aware fill, 45 classic filters, smart-filter stack in the compositor; all server-side in `image-filters.ts`, selection-aware, seeded-deterministic, `image.*` auto-MCP; verified `.dev/scripts/image-smoke.ts`. Filter gallery/blur-gallery/select-and-mask/liquify-workspace remain. Slice 3 landed (2026-12-27): non-destructive stack — adjustment layers (14 types), solid/gradient fill layers, clipping, 27 blend modes, fill opacity, layer styles (shadow/glow/stroke/overlays/satin/bevel), layer free-transform, smart-object convert, rasterize, stamp visible, layer comps, server composite preview; `image.*` procedures auto-MCP; verified `.dev/scripts/image-smoke.ts`. Groups/smart filters/warp/artboards remain. Slice 2 landed (2026-12-27): painting core — rect/ellipse/lasso selections (feather/invert, marching-ants overlay, brush/fill/gradient/adjust respect selection), layer masks (reveal/hide/from-selection/apply/invert/delete/enable, paint-on-mask), gradient (linear/radial fg→bg) + fill, eyedropper (3×3, Alt=background), fg/bg swap + swatches, server undo/redo history (30 states), duplicate/merge-down/flatten, crop-to-selection, image/canvas resize, rotate/flip/trim, brightness/contrast/saturation/hue/invert/grayscale adjustments, Export As PNG/JPEG/WebP/TIFF/GIF/AVIF with quality+scale, new-document presets/background/resolution, zoom/pan (wheel/hand/fit). All ops server-side in `image-core.ts`, exposed as `image.*` tRPC → MCP tools; verified by `.dev/scripts/image-smoke.ts`. Compound parity boxes stay unchecked until every clause verifies. Slice 1 landed (2026-12-27): the maintainer chose WebGPU + ag-psd + <!-- req:photoshop-editor-0003 -->
sharp + custom brush. Panel `image`, WebGPU 256px tile renderer, layers
(add/delete/reorder/visibility/blend/opacity), brush/eraser server engine,
PSD open/save (ag-psd), sharp import/composite/PNG export, MCP tools via
`image.*` tRPC auto-exposure. Slice-1 backing store is full-canvas layer
PNGs behind the document contract; content-addressed tile store is next. Parity target: `.agents/requirements/photoshop.md` (602 items, 0 checked).
Dependency choices below are **options for the maintainer's decision** (binding rule:
discuss dependencies first); recommendations are marked, nothing is chosen
until the maintainer picks. Server-processing rule (ADR-0017) applies throughout;
§5 defines the honest latency tiers that make it workable for painting.

## 1. Panel contract <!-- req:photoshop-editor-0004 -->

### Identity + routing <!-- req:photoshop-editor-0005 -->
- Panel id: `image` (added to `PANEL_IDS`/`PANEL_REGISTRY` in <!-- req:photoshop-editor-0006 -->
  `packages/client/src/lib/layout.ts`, lazy chunk, titleKey `image`, i18n EN/CS/SK).
  One panel instance per open document, following the editor/document
  per-file tab pattern: instance id `image:<docId>` where `docId` is the
  server document id (file-backed or account document), so Dockview tabs,
  pinned apps, saved layouts, and session restore work unchanged.
- File-type routing: opening `.psd .psb .png .jpg .jpeg .webp .tif .tiff <!-- req:photoshop-editor-0007 -->
  .gif .bmp .tga .ico .avif .heic .heif .jxl .exr .hdr .dng` + camera RAW
  extensions (`.cr2 .cr3 .nef .arw .orf .rw2 .raf .pef .srw`) + `.svg .eps
  .pdf` (rasterise/place choice dialog, PDF keeps Document panel as
  default with "Open in Image" as alternate) routes to the image panel
  from file explorer, omnibar, drag-drop, and clipboard paste. "Open with"
  context action lists Image alongside Editor/Document for every routable
  type. Extension→panel map lives in one registry table shared with
  Document routing; content sniffing (magic bytes) wins over extension.
- New document: omnibar/toolbar "New image…" opens the New dialog <!-- req:photoshop-editor-0008 -->
  (parity §1); creates a server document immediately (account-owned,
  autosaved), file association added on first Save As.

### Chrome contributions (no secondary headers in panel) <!-- req:photoshop-editor-0009 -->
- **Global toolbar** (ADR-0026): panel `actions` = New, Open, Save, <!-- req:photoshop-editor-0010 -->
  Export As, Undo, Redo, zoom % + fit/100%, proof toggle. Focused-target
  actions via `useToolbarFocus` for the active tool/layer/selection:
  e.g. selection target → Select and Mask, Inverse, Feather, Save
  Selection; layer target → Duplicate, Merge Down, Convert to Smart
  Object, Rasterize; type target → font/size/colour quick controls.
  Options-bar content (parity §30) is a focused-target contribution row,
  rendered by the global toolbar system — the panel itself contains only
  canvas, tool strip, and dockable side panels (content, per AGENTS.md:
  "canvas palettes+inspectors stay in-panel").
- **Context menu**: target types `image-layer`, `image-selection`, <!-- req:photoshop-editor-0011 -->
  `image-path`, `image-guide`, `image-artboard`, `image-channel`,
  `image-canvas` registered via `useContextActions` + `ctxAttrs`;
  customisable through `general.contextMenu` like every other target.
- **Omnibar**: commands for every menu item (parity §28) as <!-- req:photoshop-editor-0012 -->
  `useOmnibarContribution` entries with i18n labels + shortcut hints;
  fuzzy search over tools, adjustments, filters, presets, recent files,
  layer names in the active document.
- **Keybindings**: all parity §29 defaults registered in <!-- req:photoshop-editor-0013 -->
  `packages/client/src/lib/keybindings.ts` under namespace `image.*`, rebindable,
  conflict-checked against shell bindings; single-key tool shortcuts are
  active only while the image panel has focus and no text field is editing.
- **Status contributions**: zoom, document size (flat/layered), colour <!-- req:photoshop-editor-0014 -->
  mode/depth, profile, cursor position/colour, save state, server job
  progress (filter/AI/export) — via toolbar `status` contributions.

### Settings / profile layers <!-- req:photoshop-editor-0015 -->
- Settings section `image` (schema-driven, ADR-0019): general, interface, <!-- req:photoshop-editor-0016 -->
  tools, history & cache, file handling, performance, cursors,
  transparency & gamut, units & rulers, guides/grid/slices, type,
  plug-ins, technology previews — mirroring parity §23, stored in the
  settings JSON layer so profiles can ship `image.json` theme layers.
- Colour settings, workspaces, keyboard/menu/toolbar customisation, <!-- req:photoshop-editor-0017 -->
  presets (brushes/swatches/gradients/patterns/styles/actions/tool
  presets) persist per account: localStorage cache + Postgres
  ("data everywhere"), revisioned save queue (ADR-0027).
- Per-document state (zoom, scroll, active layer/tool, panel layout, <!-- req:photoshop-editor-0018 -->
  guides visibility, proof setup) persists with the document record and
  restores per account.

## 2. Document model (server) <!-- req:photoshop-editor-0019 -->

- **Tile-based raster store**: each raster layer/mask/channel is a sparse <!-- req:photoshop-editor-0020 -->
  grid of 256×256 tiles (512 for >16k canvases), content-addressed
  (hash → tile blob), copy-on-write. Untouched/transparent tiles are
  absent. Mip pyramid per layer for zoomed-out rendering, generated
  server-side incrementally on tile write.
- **Layer tree** as structured data: kind (raster, group, adjustment, <!-- req:photoshop-editor-0021 -->
  fill, type, shape, smart object, frame, artboard, video, 3D), blend
  mode, opacity/fill, masks (raster tile grid + vector path), clipping,
  locks, colour label, layer styles (parameter tree), smart filters,
  transform. Adjustment/fill/type/shape layers store parameters only;
  pixels are derived.
- **Document record**: canvas size, resolution, colour mode + bit depth, <!-- req:photoshop-editor-0022 -->
  working profile, artboards, guides, slices, channels (alpha/spot),
  paths, layer comps, metadata (EXIF/XMP/IPTC), colour samplers, notes,
  history (see §3), provenance (AI operations + model versions).
- **Persistence**: Postgres rows for document/layer tree/history metadata; <!-- req:photoshop-editor-0023 -->
  tile blobs in server file store under the project data dir
  (content-addressed, deduplicated across layers/documents/versions).
  File-backed documents additionally track source path + mtime; Save
  writes the file, autosave writes the server copy + recovery snapshot.
- **Operations**: every edit is a typed operation (`paint.stroke`, <!-- req:photoshop-editor-0024 -->
  `layer.add`, `adjust.curves`, `transform.commit`, `filter.apply`, …)
  validated server-side, applied to produce new tile versions + tree
  diffs, appended to the operation journal. Operation schema is the
  contract shared by client, actions/scripts (§21 parity), batch, and
  collaboration — one mechanism, four consumers.

## 3. Compositing, history, colour pipeline <!-- req:photoshop-editor-0025 -->

- **Compositor (server)**: evaluates the layer tree bottom-up over the <!-- req:photoshop-editor-0026 -->
  visible tile region at the requested mip level: blend modes, opacity/
  fill, masks, clipping, group pass-through/isolated semantics,
  adjustment layers, layer styles, smart filters, Blend If, knockout.
  Region-incremental: an operation marks dirty tiles; only affected
  composite tiles recompute (dependency graph layer→composite tile).
  Composite tiles stream to the client as encoded images (PNG/WebP
  lossless for exactness at 100%, lossy preview acceptable below 50%
  zoom — exactness toggle in settings).
- **History/undo**: operation journal + tile copy-on-write gives undo by <!-- req:photoshop-editor-0027 -->
  reverting to prior tile versions/tree state; history panel states =
  journal entries, snapshots = pinned journal positions (tile refs keep
  them alive). Non-linear history = branch pointer. History depth
  preference caps retained states; purge drops unreferenced tiles.
  Undo is per-user in collaboration (own operations only).
- **Colour pipeline**: internal working space per document (mode + bit <!-- req:photoshop-editor-0028 -->
  depth + profile). Blending in working space with optional gamma-correct
  blending (parity §14); 32-bit float path for HDR; 16-bit integer path;
  8-bit with dithering on depth reduction. Display conversion
  (working → display profile, proof simulation, gamut warning) happens
  server-side per composite tile, so the client displays finished pixels
  and wide-gamut/HDR display is a tile-encoding choice. Colour
  conversions via ICC engine (dependency decision D6).

## 4. Client rendering <!-- req:photoshop-editor-0029 -->

- Canvas surface draws server composite tiles for the viewport at the <!-- req:photoshop-editor-0030 -->
  current zoom/mip, plus client-side chrome only: marching ants,
  transform handles, guides/grid/rulers, brush cursor ring, path
  anchors, comment pins, remote presence. Chrome is vector overlay —
  no image computation.
- Pan/zoom is client-side transform of already-received tiles with <!-- req:photoshop-editor-0031 -->
  progressive refinement: server sends the exact mip tiles for the new
  viewport; stale tiles scale as placeholders until replaced.
- Panels (Layers/Channels/Paths/Properties/Adjustments/…) are React <!-- req:photoshop-editor-0032 -->
  views over the server layer tree, updated by websocket diffs
  (tree patches + dirty tile list), following the existing
  optimistic-echo + reconcile pattern.

## 5. Server-processing split + latency tiers (ADR-0017) <!-- req:photoshop-editor-0033 -->

Photoshop interaction has three latency classes. The tiers below keep <!-- req:photoshop-editor-0034 -->
ADR-0017 ("all processing server, client frontend only") honest: the
client never computes document pixels of record; where it draws a
preview, the server result replaces it and is the only thing saved,
exported, or seen by collaborators.

- **Tier 0 — server authoritative, request/response.** Everything except <!-- req:photoshop-editor-0035 -->
  live strokes/transforms: adjustments, filters, selections, layer ops,
  transforms on commit, colour conversion, RAW, AI, import/export.
  Client sends the operation, server applies + returns dirty composite
  tiles. Budget: operation ack + first tiles < 100 ms on the tailnet for
  interactive ops; long ops (filters/AI/export) run as server jobs with
  progress + cancel.
- **Tier 1 — optimistic preview, server reconcile (brush strokes, <!-- req:photoshop-editor-0036 -->
  eraser, clone/heal preview, liquify, transform drag, crop drag).**
  Pointer samples stream to the server (batched per animation frame,
  WebSocket). The client draws a *provisional* stroke preview using the
  brush tip sprite + colour the server issued for the current tool
  settings (a stamp, not a brush engine: no dynamics, blending, or
  compositing logic client-side — preview is alpha-stamped dabs over the
  last composite). Server runs the real brush engine on the same samples
  and streams back authoritative dirty tiles; preview dabs under
  reconciled tiles are discarded. On pointer-up the stroke commits as
  one journal operation. If preview and server result differ visibly
  (dynamics, blend modes, texture), the server tiles win within one
  round-trip; the preview exists only to hide that round-trip.
  Honest limit: on a high-latency link the preview *is* what the user
  sees mid-stroke, so preview fidelity (tip shape/size/opacity) must be
  close; blend-mode/textured brushes will visibly settle on reconcile.
  This is the same optimistic-echo pattern ADR-0017 already accepts for
  typing, extended to dabs.
- **Tier 2 — GPU compositing.** Compositing runs on the server GPU when <!-- req:photoshop-editor-0037 -->
  available (headless WebGPU/Vulkan compute or CUDA via the chosen
  imaging library), CPU tile pipeline otherwise; identical results are
  a verification requirement (determinism, parity §27). The client GPU
  only composites finished tiles + overlay chrome (browser canvas).
  Client-side WebGL/WebGPU *document* compositing is explicitly out:
  it would move processing to the client and fork results per device.
- **Offline**: operations queue client-side (samples + ops), preview <!-- req:photoshop-editor-0038 -->
  continues from last composite, replay on reconnect; conflicts resolve
  server-side by journal order with surfacing UI (parity §39).

Proposed ADR-0028 (on approval): "Image editor latency tiers" recording <!-- req:photoshop-editor-0039 -->
Tier 1 preview semantics as the ADR-0017 interpretation for painting.

## 6. Dependency options — FOR MAINTAINER DECISION <!-- req:photoshop-editor-0040 -->

Nothing below is installed or chosen. Each row: options, trade-offs, <!-- req:photoshop-editor-0041 -->
recommendation. Sizes/licences are as known 2026-12; verify at pick time.

### D1. Client tile rendering surface <!-- req:photoshop-editor-0042 -->
<!-- req:photoshop-editor-0043 -->

| Option | Trade-offs |
|---|---|
| **Canvas2D** (recommended) | Zero deps; draws tiles + overlay easily; pan/zoom transforms fine; huge viewports at 12800% need care but tiles bound the work. | <!-- req:photoshop-editor-0106 -->
| WebGL2 | Faster tile compositing/zoom smoothing; shader code to maintain; context limits with many panels. | <!-- req:photoshop-editor-0107 -->
| WebGPU | Modern, compute available — but client compute is out by ADR-0017, so benefit is rendering only; browser support still uneven. | <!-- req:photoshop-editor-0108 -->
Recommendation: Canvas2D; revisit only if profiling shows tile-draw cost. <!-- req:photoshop-editor-0044 -->

### D2. PSD/PSB read/write <!-- req:photoshop-editor-0045 -->
<!-- req:photoshop-editor-0046 -->

| Option | Trade-offs |
|---|---|
| **ag-psd** (recommended starting point) | TypeScript, actively maintained, reads/writes layers, text, smart objects, adjustment layers (partial), layer effects (partial); runs in Bun server-side; MIT. Gaps need upstream PRs or local patches. | <!-- req:photoshop-editor-0109 -->
| psd.js | Older, read-mostly, CoffeeScript heritage, weak write support. | <!-- req:photoshop-editor-0110 -->
| Custom PSD codec | Full control incl. opaque tagged-block pass-through; large effort (RLE/ZIP layer data, descriptors, text engine data); the only route to guaranteed round-trip of unknown features. | <!-- req:photoshop-editor-0111 -->
| libvips via sharp (D3) | Reads PSD composite + layers via ImageMagick delegate in some builds; no layered write. | <!-- req:photoshop-editor-0112 -->
Recommendation: ag-psd first, with a fixture corpus (§9) measuring <!-- req:photoshop-editor-0047 -->
round-trip loss; custom codec only for the gaps the corpus proves matter.

### D3. Server raster imaging core <!-- req:photoshop-editor-0048 -->
<!-- req:photoshop-editor-0049 -->

| Option | Trade-offs |
|---|---|
| **libvips via sharp** (recommended) | Very fast tiled/streaming ops, huge format coverage (JPEG/PNG/WebP/TIFF/AVIF/HEIC via libheif, JPEG XL, OpenEXR), ICC via lcms, 16-bit; native binary dependency on the VM; blend/adjustment coverage partial — custom ops still needed. | <!-- req:photoshop-editor-0113 -->
| ImageMagick (magick CLI/library) | Broadest format/filter coverage incl. some PSD; slower, security surface, licence fine (Apache-like); shelling out per op is clunky. | <!-- req:photoshop-editor-0114 -->
| OpenCV native (C++/Python) | Best for inpainting/seamless clone/features; heavy; colour management weak. | <!-- req:photoshop-editor-0115 -->
| Pure TypeScript/Bun custom | No native deps, full determinism control; every codec/filter hand-built — years of work for parity breadth. | <!-- req:photoshop-editor-0116 -->
| Rust image crates (image, resvg, ravif…) via napi/CLI | Fast, safe; another toolchain on the VM (no Rust currently; Tauri builds on Mac). | <!-- req:photoshop-editor-0117 -->
Recommendation: sharp/libvips as codec + resize/convert engine; custom <!-- req:photoshop-editor-0050 -->
tile compositor + brush/adjustment math in TypeScript (Bun) over raw
tile buffers; OpenCV only if retouch quality demands it (D4).

### D4. Retouch/AI compute <!-- req:photoshop-editor-0051 -->
<!-- req:photoshop-editor-0052 -->

| Option | Trade-offs |
|---|---|
| **Server models via existing LiteLLM gateway + local models** (recommended split) | Generative fill/remove/upscale via hosted image models through the gateway (cost, network, content policy); select subject/sky/background, denoise, depth via local ONNX models on server (rembg/BiRefNet-class, Real-ESRGAN-class) — deterministic, offline, no per-call cost. | <!-- req:photoshop-editor-0118 -->
| OpenCV WASM (client) | Violates ADR-0017; rejected. | <!-- req:photoshop-editor-0119 -->
| OpenCV native (server) | Classical inpainting/seamless-clone/Poisson, feature alignment for photomerge; native dep; quality below modern models for generative tasks. | <!-- req:photoshop-editor-0120 -->
Recommendation: local ONNX (onnxruntime-node) for segmentation/denoise/ <!-- req:photoshop-editor-0053 -->
upscale; gateway models for generative fill/expand; OpenCV native only
for photomerge alignment + Poisson blending if custom proves weak.

### D5. Brush engine <!-- req:photoshop-editor-0054 -->
<!-- req:photoshop-editor-0055 -->

| Option | Trade-offs |
|---|---|
| **Custom TypeScript brush engine** (recommended) | Dynamics/scatter/texture/dual/mixer semantics are Photoshop-specific; no library matches; tile-local dab stamping is tractable and deterministic; performance via typed arrays + tile bounds. | <!-- req:photoshop-editor-0121 -->
| libmypaint (C, via FFI) | Proven dynamics engine (MyPaint brushes); brush model differs from Photoshop's (no dual/texture parity); FFI/native build on VM. | <!-- req:photoshop-editor-0122 -->
| Krita brush engines | GPL, C++/Qt — licence + embedding both blockers. | <!-- req:photoshop-editor-0123 -->
Recommendation: custom; tip sprites + dab math are the core, dynamics <!-- req:photoshop-editor-0056 -->
layered per parity §7 order.

### D6. Colour management (ICC) <!-- req:photoshop-editor-0057 -->
<!-- req:photoshop-editor-0058 -->

| Option | Trade-offs |
|---|---|
| **LittleCMS (lcms2) via libvips/sharp + wasm build for gaps** (recommended) | Industry-standard ICC engine (what Photoshop-class tools use); sharp already links it; direct bindings needed for proofing/CMYK separation control. | <!-- req:photoshop-editor-0124 -->
| Custom ICC profile parser/transforms | sRGB/AdobeRGB matrix profiles easy; LUT profiles, CMYK, rendering intents are a research project. | <!-- req:photoshop-editor-0125 -->
| colour-science (Python) | Excellent colour math; Python service on the VM for conversions only. | <!-- req:photoshop-editor-0126 -->
Recommendation: lcms2 everywhere; bundle ICC profiles (sRGB, Adobe RGB, <!-- req:photoshop-editor-0059 -->
ProPhoto, Display P3, common CMYK coated/uncoated) as server assets —
note Adobe's own CMYK profiles are not redistributable (§10).

### D7. RAW development <!-- req:photoshop-editor-0060 -->
<!-- req:photoshop-editor-0061 -->

| Option | Trade-offs |
|---|---|
| **LibRaw** (recommended) | De-facto open RAW decoder (DNG + all camera formats), demosaic algorithms, metadata; native lib; Camera Raw *look* (profiles, local adjustments) is ours to build on top. | <!-- req:photoshop-editor-0127 -->
| rawtherapee-cli / darktable-cli | Full develop pipelines headless; heavy, look differs from ACR, GPL. | <!-- req:photoshop-editor-0128 -->
| dcraw | Unmaintained ancestor of LibRaw. | <!-- req:photoshop-editor-0129 -->
Recommendation: LibRaw decode + our adjustment pipeline = Camera Raw <!-- req:photoshop-editor-0062 -->
workspace (parity §16).

### D8. Type rendering (server) <!-- req:photoshop-editor-0063 -->
<!-- req:photoshop-editor-0064 -->

| Option | Trade-offs |
|---|---|
| **HarfBuzz + FreeType** (via existing Typst/font stack or node-canvas/skia) | Correct shaping/OpenType/variable/colour fonts; native deps; text layout (paragraph composer) still custom. | <!-- req:photoshop-editor-0130 -->
| CanvasKit (Skia WASM, server-side in Bun) | One library: shaping, rasterising, paths, gradients, blend modes — could double as compositor; WASM size, Skia semantics ≠ Photoshop semantics in places. | <!-- req:photoshop-editor-0131 -->
| resvg/usvg (Rust) | SVG/shape rendering excellent; type layout limited. | <!-- req:photoshop-editor-0132 -->
Recommendation: decide with D3 — if CanvasKit is adopted server-side it <!-- req:photoshop-editor-0065 -->
covers type + shapes + some compositing; otherwise HarfBuzz/FreeType.

### D9. PDF/EPS/SVG rasterise + PDF write <!-- req:photoshop-editor-0066 -->
Existing stack first: pdf.js (server extraction already), Typst/pandoc <!-- req:photoshop-editor-0067 -->
for PDF write; Ghostscript for EPS/PDF rasterise at print resolution
(AGPL — invoke as separate process, licence review needed) vs MuPDF
(AGPL/commercial). SVG via resvg or sharp/librsvg.

## 7. File-format strategy <!-- req:photoshop-editor-0068 -->

- **Native document** = server document (§2); PSD is the interchange <!-- req:photoshop-editor-0069 -->
  format, not the storage format. Save to `.psd/.psb` serialises the
  layer tree + tiles; open parses into the model.
- **PSD round-trip fidelity, stated positively**: layers/groups/masks/ <!-- req:photoshop-editor-0070 -->
  clipping/blend/opacity, adjustment + fill layers with parameters,
  layer styles, smart objects (embedded; linked relinked by path),
  editable type, shape layers, channels/spot, paths, guides, comps,
  ICC, EXIF/XMP, and the maximise-compatibility composite round-trip
  through the fixture corpus (§9) with pixel-identical composite
  (tolerance: exact for 8-bit RGB fixtures). Features outside the model
  (unknown tagged blocks, newer Photoshop descriptors) are preserved
  opaquely per layer/document and written back unchanged on re-save, so
  a Dockflow edit never silently strips data Photoshop put there.
  Generative layers import as raster + mask + prompt metadata; re-export
  writes them as raster layers with provenance in XMP (Adobe's
  generative layer format is proprietary — §10).
- **Export formats** via D3 codecs with ICC/metadata control (parity <!-- req:photoshop-editor-0071 -->
  §26 matrix); Export As / Save for Web / Generators share one server
  export pipeline with per-format option schemas.
- **Presets** import/export in Photoshop formats (.abr/.asl/.aco/.ase/ <!-- req:photoshop-editor-0072 -->
  .grd/.pat/.atn/.tpl/.csh/.kys/.xmp/.cube) — parsers are small,
  documented-by-community formats; each lands with its panel.

## 8. Sequencing (shippable slices, top-down through parity list) <!-- req:photoshop-editor-0073 -->

Each slice ships usable + verified, flips its parity boxes in the same <!-- req:photoshop-editor-0074 -->
change, and leaves the panel strictly more capable. Slices assume D1–D9
picked; slice 0 is the decision + spike slice.

0. **Decisions + spikes**: the maintainer picks D1–D9; spike PSD fixture <!-- req:photoshop-editor-0075 -->
   round-trip (ag-psd), tile compositor throughput, Tier-1 stroke
   latency on tailnet; ADR-0028. Exit: measured numbers in this doc.
1. **Viewer + basic edit**: panel, routing, open PNG/JPEG/WebP/TIFF/PSD <!-- req:photoshop-editor-0076 -->
   (composite + layers read), canvas zoom/pan/rulers/guides, layers
   panel (visibility/opacity/blend/reorder), crop, image/canvas size,
   save PSD/PNG/JPEG, Export As. (Parity §§1–4 core.)
2. **Painting core**: brush engine v1 (round/sampled tips, dynamics <!-- req:photoshop-editor-0077 -->
   basics, presets), eraser, eyedropper, colour/swatches/gradients,
   selections (marquee/lasso/wand/quick), masks, history panel.
   Tier-1 preview live. (Parity §§6–8 core.)
3. **Non-destructive stack**: adjustment + fill layers (all §11), <!-- req:photoshop-editor-0078 -->
   clipping, layer styles (all §5), smart objects embedded/linked,
   smart filters, transform/warp/puppet, layer comps, artboards.
4. **Retouch + filters**: clone/heal/patch/content-aware fill/move, <!-- req:photoshop-editor-0079 -->
   liquify, filter gallery + classic filters (§15), blur gallery,
   select-and-mask, colour range, focus area.
5. **Colour + print**: modes (CMYK/Lab/gray/indexed/duotone/bitmap), <!-- req:photoshop-editor-0080 -->
   16/32-bit, ICC assign/convert/proof/gamut, print dialog, PDF write,
   Save for Web, generators, batch/actions/scripts.
6. **Type + shapes**: type tool full (§12), shape layers (§13), paths <!-- req:photoshop-editor-0081 -->
   complete, frame tool, glyphs, styles.
7. **Camera Raw + HDR + panorama**: RAW workspace, local masks, <!-- req:photoshop-editor-0082 -->
   merge HDR/photomerge/focus stack, 32-bit toning.
8. **AI**: select subject/sky/people, remove background/sky replace, <!-- req:photoshop-editor-0083 -->
   neural filters, generative fill/expand/remove/upscale, content
   credentials, model/version provenance.
9. **Long tail**: 3D/video/timeline (§20), variables/data sets, <!-- req:photoshop-editor-0084 -->
   plugins API, collaboration co-editing, remaining parity boxes.

## 9. Verification plan <!-- req:photoshop-editor-0085 -->

- **Fixture corpus** (`.dev/tests/fixtures/image/`): Photoshop-authored PSDs <!-- req:photoshop-editor-0086 -->
  covering each layer kind/style/adjustment/smart object/type/shape/
  channel/comp; reference composites exported from Photoshop. CI checks:
  open → composite pixel-diff vs reference (exact/tolerance per fixture),
  open → save → reopen diff, open → save → Photoshop-reopen composite
  (manual, per release, until automated).
- **Blend/adjustment/filter matrices** (parity §§34–36) as generated <!-- req:photoshop-editor-0087 -->
  reference swatches with numeric assertions, 8/16/32-bit.
- **Smoke tests** per slice (`.dev/scripts/image-*-smoke.ts`, house pattern): <!-- req:photoshop-editor-0088 -->
  operation journal replay determinism, tile store dedupe/purge,
  Tier-1 stroke reconcile (preview discarded, server tiles final),
  export matrix encode/decode, preset import/export.
- **Live verification**: headless Chrome screenshots of panel states + <!-- req:photoshop-editor-0089 -->
  scripted pointer strokes measuring stroke-to-tile latency; parity
  boxes flip only with the verification note (house rule).
- **Performance budgets**: panel open instant from prefetched chunk; <!-- req:photoshop-editor-0090 -->
  8k layered document first tiles < 1 s; stroke ack < 50 ms tailnet;
  zoom/pan 60 fps tile transform; server memory ceiling per document
  with graceful eviction (parity §41).

## 10. Risks & hard limits (stated plainly) <!-- req:photoshop-editor-0091 -->

- **Adobe proprietary AI** (Firefly generative fill, Adobe's neural <!-- req:photoshop-editor-0092 -->
  models, Select Subject internals): not available to embed. Dockflow
  equivalents run on gateway/local models (D4); results differ in look
  and prompt behaviour — parity is behavioural (same workflow, comparable
  quality), verified per feature, and generated content carries
  Dockflow provenance + C2PA credentials.
- **CMYK licensing**: Adobe's CMYK ICC profiles (U.S. Web Coated SWOP, <!-- req:photoshop-editor-0093 -->
  Coated FOGRA27, etc.) are Adobe-licensed and not redistributable;
  Dockflow ships open profiles (eci/ISO FOGRA39-class, GRACol-class
  where licence allows) and imports user-supplied profiles. Pantone
  libraries are licensed colour data — Dockflow ships the colour-book
  mechanism + open libraries; Pantone books load from user-supplied
  files. Spot-colour *workflow* is full parity; the proprietary data
  is bring-your-own.
- **RAW demosaic + camera profiles**: LibRaw decodes everything; <!-- req:photoshop-editor-0094 -->
  Adobe's camera-matching profiles and ACR default look are proprietary
  — Dockflow profiles approximate the look, DNG profile import supported.
  New cameras lag LibRaw releases by weeks.
- **PSD format**: publicly documented spec lags Photoshop; newest <!-- req:photoshop-editor-0095 -->
  features (generative layers, latest adjustment descriptors) arrive
  via opaque preservation (§7) until reverse-engineered or documented.
- **Fonts**: Adobe Fonts activation is an Adobe service; Dockflow uses <!-- req:photoshop-editor-0096 -->
  a server font library + user fonts, missing-font substitution and
  font matching included (parity §12).
- **3D/video**: Photoshop's 3D is itself deprecated by Adobe; parity <!-- req:photoshop-editor-0097 -->
  §20 is sequenced last and may ship as documented-status per
  sub-feature with the maintainer's agreement. Video/timeline is achievable
  (server ffmpeg-class pipeline — another dependency decision when
  slice 9 starts).
- **Performance ceiling**: server compositing of 30k×30k, 100-layer, <!-- req:photoshop-editor-0098 -->
  32-bit documents is GPU-or-patience; Tier 0 jobs show progress and
  cancel cleanly rather than blocking the panel. Client preview (Tier 1)
  keeps painting responsive regardless.
- **Licence review queue** before slice 1: Ghostscript/MuPDF (AGPL), <!-- req:photoshop-editor-0099 -->
  libheif HEVC patent pool (HEIC encode), JPEG XL/AVIF (royalty-free),
  ONNX model licences per model, ICC profile redistribution, colour
  book data. Each pick in D1–D9 records its licence in the ADR.

## 11. Decisions needed from the maintainer <!-- req:photoshop-editor-0100 -->

1. D1–D9 dependency picks (recommendations marked; D2 PSD + D3 imaging <!-- req:photoshop-editor-0101 -->
   core + D8 type are the load-bearing three).
2. Tier-1 optimistic stroke preview as the ADR-0017 interpretation for <!-- req:photoshop-editor-0102 -->
   painting (ADR-0028), incl. preview-fidelity honesty limits (§5).
3. AI sourcing: gateway generative models (cost/policy) vs local-only. <!-- req:photoshop-editor-0103 -->
4. Slice order confirmation (§8) — in particular type/shapes (slice 6) <!-- req:photoshop-editor-0104 -->
   vs Camera Raw (slice 7) vs AI (slice 8) priority.
5. 3D/video scope: full parity attempt vs documented-status (§10). <!-- req:photoshop-editor-0105 -->
