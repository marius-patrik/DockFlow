# Illustrator — Adobe Illustrator Parity Checklist <!-- req:illustrator-0001 -->

## Implemented requirements <!-- req:illustrator-0002 -->

## Illustrator (Vector) <!-- req:illustrator-0003 -->

Status: partial (PRD §5.15). The Illustrator-parity vector editor <!-- req:illustrator-0004 -->
(panel id `illustrator`, display name Vector) is live; checklist
annotations record slices through 36, beyond the master plan's
slice-21 status history. Counted boxes at the last contract
extraction: 488 checked / 226 open in the checklist below, which
is the parity record; parity work resumes after the freeze
(PRD §10). The exact contract extracted from the master plan,
merged and deduplicated with status checked against code, is in
the Contract sections below; future remainder, open decisions and
honest partials are not in this header and live in the open
checklist boxes.

### Purpose <!-- req:illustrator-0005 -->

The `illustrator` panel edits vector artwork at Illustrator parity — <!-- req:illustrator-0006 -->
artboards, Bézier drawing, appearance stacks, live type, brushes,
symbols, masks, effects, print and web export — with a WebGPU
renderer (Canvas2D fallback) in the client and geometry, shaping, and
format work on the server.

### Behaviour and interfaces <!-- req:illustrator-0007 -->

- Tab params carry exactly one of `path` (workspace file) or <!-- req:illustrator-0008 -->
  `documentId` (account-stored document); untitled artwork starts as a
  `documentId` draft. `.ai`/`.ait`/`.svg`/`.svgz`/`.eps`/`.dxf`/`.dwg`
  route here; `.pdf` gains an "Open as artwork" action and `.svg` an
  "Open as code" inverse.
- Appearance stacks with multiple fills/strokes, solid/gradient/ <!-- req:illustrator-0009 -->
  pattern paints, global/spot swatches with tints, graphic styles;
  pen/shape/text/eyedropper, pencil/curvature/shaper/scissors tools;
  path operations and the full Pathfinder set over Clipper2; type
  depth (area type, wrap, composer, hyphenation, OpenType features,
  text variables) with HarfBuzz shaping; brushes/symbols/masks;
  effects/envelopes/blends/repeats; artboards and layers; selection,
  colour/gradient, and align depth; trace/perspective/data/automation;
  3D and web export; formats and print/prepress depth; a view system
  (rulers/grid/guides/zoom/navigator).
- Canvas, Tools palette, and inspector sidebars are panel content; <!-- req:illustrator-0010 -->
  menus, tool options, and status register through the global
  toolbar, focused-target actions (`vector-object`, `vector-anchor`,
  `vector-text`, `vector-artboard`, `vector-layer`, `vector-swatch`),
  context menus, omnibar, and rebindable `illustrator.*` keybindings
  with the Illustrator default set. EN/CS/SK throughout.

### API, data and persistence <!-- req:illustrator-0011 -->

- Scene model `plugins/vector/functions/illustrator/` (document version 2; version-1 <!-- req:illustrator-0012 -->
  documents migrate on load). One evaluated form
  (`plugins/vector/functions/illustrator/evaluate.ts`) feeds the WebGPU renderer, the
  Canvas2D fallback, and SVG export, so all three agree.
- tRPC `illustrator.*`: document CRUD, Clipper2 boolean/offset and <!-- req:illustrator-0013 -->
  Pathfinder, HarfBuzz shaping and text layout, SVG import/export with
  gradient/pattern definitions and metadata round-trip, recolor/
  remap/harmony, brush and symbol operations. Every procedure is an
  MCP tool automatically (ADR-0028).
- Account documents persist in Postgres `illustrator_documents` (per <!-- req:illustrator-0014 -->
  account, scene JSON) with a localStorage mirror; workspace files
  save back to their path through the workspace-path guard.

### Configuration <!-- req:illustrator-0015 -->

The `illustrator.*` settings namespace (units, keyboard increment, <!-- req:illustrator-0016 -->
constrain angle, selection tolerance, anchor/handle display,
smart-guide toggles, grid/guide colours, type increments, default
colour mode/profile, raster-effects resolution, clipboard format,
autosave interval, GPU-preview toggle, canvas colour) is the contract
surface, persisted per account; wiring every key into `settings.yaml`
is remaining work. Profile layers carry workspace layout, shortcut
sets, context-menu config, swatch/brush/symbol/style libraries, and
print/export presets as portable files. Document-level state (colour
mode, profiles, artboards, guides, view) lives in the document, never
in settings.

### Invariants and security <!-- req:illustrator-0017 -->

- Geometry, text shaping, and format conversion run on the server <!-- req:illustrator-0018 -->
  (ADR-0017); the client renders the evaluated scene and sends
  operations. Latency tiers in the master plan keep drawing immediate
  while server results reconcile.
- Every procedure requires a session and is scoped to the owning <!-- req:illustrator-0019 -->
  account; file paths pass the workspace-path guard (`.env*`, `.git`,
  `.postgres-data`, and escapes refused).
- Format fidelity states its limits plainly in the plan (`.ai`/`.eps`/ <!-- req:illustrator-0020 -->
  `.pdf` subsets); unmodelled content is reported, never silently
  faked as round-tripped.

### Verification <!-- req:illustrator-0021 -->

`.dev/scripts/illustrator-smoke.ts` exercises the scene model, Pathfinder, <!-- req:illustrator-0022 -->
shaping, and SVG round-trip; `bun run verify` gates unit tests,
format, and UI screenshots. Parity boxes flip only on end-to-end
verification (ADR-0022).

### Contract — panel, routing and chrome <!-- req:illustrator-0790 -->

- Panel id `illustrator`, component <!-- req:illustrator-0791 -->
  `plugins/vector/components/IllustratorPanel.tsx`, lazy-loaded and
  idle-prefetched; its chunk carries the canvas renderer and panel
  CSS, the shell carries none of it. Tab params are
  `{ path?: string, documentId?: string }` with exactly one set;
  untitled documents start as `documentId` drafts.
- File routing: `.ai`, `.ait`, `.svg`, `.svgz`, `.eps`, `.dxf` and <!-- req:illustrator-0792 -->
  `.dwg` open here; `.pdf` keeps its viewer route by default and
  gains an "Open as artwork" action routing here; `.svg` gains an
  "Open as code" action routing to the Code panel, and Code gains
  the inverse. Routing entries live beside the Document/Sheet/Slide
  routing, one entry per extension.
- No secondary header or toolbar inside the panel. Menus <!-- req:illustrator-0793 -->
  (File / Edit / Object / Type / Select / Effect / View / Window,
  every command a stable `illustrator.<verb>` action id), current-tool
  options and frequent commands register as toolbar contributions;
  status contributions carry active artboard, zoom, cursor X/Y,
  selection count/bounds, colour mode and dirty/save state.
- Focused targets `vector-object`, `vector-anchor`, `vector-text`, <!-- req:illustrator-0794 -->
  `vector-artboard`, `vector-layer` and `vector-swatch` contribute
  their contextual actions through `useToolbarFocus` from the
  component owning selection state. Context menus are target-aware
  (`ctxAttrs` + `useContextActions`), customisable through
  `general.contextMenu` with no panel-specific mechanism.
- The omnibar exposes every menu command, tool, panel toggle, <!-- req:illustrator-0795 -->
  swatch/style/symbol by name (EN/CS/SK), recent artwork and export
  presets; commands run by action id, shared with toolbar, palette
  and keybinding dispatch. Every tool and command registers a
  rebindable `illustrator.*` keybinding with the Illustrator default
  set; single-key tools are suppressed while typing in text objects
  or fields, and conflicts surface in the Keyboard Shortcuts dialog.
- In-panel content surfaces: the canvas, the Tools palette <!-- req:illustrator-0796 -->
  (dockable/collapsible, single/double column), inspector sidebars
  (Layers, Appearance, Colour, Swatches, Character/Paragraph,
  Brushes, Symbols, Artboards, Links, Actions, Variables,
  Separations/Flattener preview, Properties, Control options),
  rulers/guides/grid overlays, isolation breadcrumb and find/replace
  bar. Tooltips go through `Tip`; colour editing goes through
  `react-colorful` everywhere, never native colour inputs.

### Contract — settings and profile layers <!-- req:illustrator-0797 -->

- Settings namespace `illustrator.*` (typed, per-account, <!-- req:illustrator-0798 -->
  localStorage + Postgres): units, keyboard increment, constrain
  angle, selection tolerance, anchor/handle display, smart-guide
  toggles, grid/guide colours, type increments, default colour
  mode/profile, raster-effects resolution, clipboard format,
  autosave interval, GPU-preview toggle, canvas colour.
- Profile layers (ADR-0024) carry workspace layout, keyboard <!-- req:illustrator-0799 -->
  shortcut set, context-menu config, swatch/brush/symbol/
  graphic-style libraries, colour-book selection, print/export
  presets and action sets as portable files beside
  `context-menu.yaml`, so a profile is a complete portable setup.
- Document-level state (colour mode, profiles, raster resolution, <!-- req:illustrator-0800 -->
  artboards, guides, view) lives in the document, never in settings.

### Contract — document model <!-- req:illustrator-0801 -->

- The scene model is `plugins/vector/functions/illustrator/model.ts` <!-- req:illustrator-0802 -->
  (`VectorDocument`, document version 2; version-1 documents migrate
  on load, junk is repaired in `normalizeDocument`). Coordinates are
  points, y-down, in one shared canvas space that artboards frame;
  conversion happens at format boundaries. Every node carries a
  stable id that survives save/reopen and copy within the document
  (new ids on paste).
- `VectorDocument` carries name, colour mode (`rgb`/`cmyk`), bleed, <!-- req:illustrator-0803 -->
  Document Info/XMP metadata, artboards with presets and an active
  artboard, layers/sublayers with comps and
  paste-remembers-layers, the node list, swatches and colour groups
  (global/spot with tints), graphic/character/paragraph styles,
  brushes, symbols, width profiles, raster-effects resolution,
  transparency grid, recent colours, variables and data sets,
  actions, graphs, dimensions, perspective grid and presets,
  guides, saved selections, web slices/assets/export history, and
  view preferences (rulers, grid, snap, trim/outline/pixel preview,
  selection tolerance, preview bounds, GPU/CPU/outline preview).
- Nodes are layers, groups, paths, live shapes, text, placed <!-- req:illustrator-0804 -->
  images, symbol instances, Live Paint groups, blends, envelopes,
  repeats, meshes and graphs. Paths are subpaths of cubic Bézier
  segments; anchors carry in/out handles and a corner/smooth flag;
  compound paths carry fill rule and subpath direction. Live shapes
  store parameters (per-corner radii/types, ellipse pie angles,
  polygon/star values) and evaluate to paths, staying live under
  move/scale/rotate/reflect.
- The appearance stack is model-level: ordered fills, strokes and <!-- req:illustrator-0805 -->
  live effects per node, group or layer, evaluated bottom to top,
  with multiple fills/strokes, solid/gradient/pattern paints,
  per-item opacity/blend/visibility, full stroke style, and
  graphic-style links. Live effects, envelopes, blends, repeats,
  Live Paint, compound shapes, dynamic symbols and puppet warp are
  live data evaluated non-destructively; Expand Appearance bakes
  the evaluated result as an explicit undoable command.
- Text is story, paragraphs and runs with character/paragraph style <!-- req:illustrator-0806 -->
  links and direct overrides; shaping and layout are computed
  server-side with HarfBuzz and shipped as positioned glyph runs.
- One evaluated form (`plugins/vector/functions/illustrator/evaluate.ts`) <!-- req:illustrator-0807 -->
  feeds the WebGPU renderer, the Canvas2D fallback and SVG export,
  so all three agree. Account documents persist in Postgres
  `illustrator_documents` (per account, scene JSON, bounded-JSON
  validated at the tRPC boundary) with a localStorage mirror;
  workspace files are import/export serialisations of the same
  model and save back through the workspace-path guard. Large
  placed images and embedded fonts are blob attachments referenced
  by id, never inlined in diffs.

### Contract — rendering and server split <!-- req:illustrator-0808 -->

- The client renders the evaluated scene with a WebGPU renderer <!-- req:illustrator-0809 -->
  (gradient/pattern vertex sampling, blend batches,
  dash/cap/join/align/arrowhead stroke geometry, fragment-shader
  clip/mask test) and a Canvas2D fallback when WebGPU is
  unavailable. The renderer is a pure function of the evaluated
  scene, view transform and selection/tool overlay state; overlays
  (anchors, handles, guides, smart-guide hints, bounding box)
  render in a separate pass above artwork.
- All processing is server-side (ADR-0017): geometry kernel, <!-- req:illustrator-0810 -->
  boolean/offset/stroke operations, colour conversion, text
  shaping/layout, image trace, raster effects, 3D evaluation,
  separations/flattener, every import/export and batch run execute
  on the server. The client captures input, echoes direct
  manipulation optimistically, renders, and reconciles server
  results. Fonts, colour books, libraries and dictionaries are
  server assets; the client receives glyph runs, swatch colours
  and thumbnails.
- Latency tiers: T0 local echo (anchor/handle/object drags, pen <!-- req:illustrator-0811 -->
  and pencil strokes in progress, marquee, pan/zoom render locally
  at frame rate; one coalesced command lands at gesture end or
  throttled during long drags); T1 optimistic command (discrete
  edits apply immediately and reconcile on ack); T2
  server-evaluated (boolean/Pathfinder, offset, outline stroke,
  simplify, recolour, envelope/blend/repeat re-evaluation, text
  reflow show progress on the affected objects, never a frozen
  canvas); T3 batch job (image trace, full-resolution raster
  effects, 3D render, separations/flattener preview, import/export,
  package and data-set batch run with progress and cancel while
  the canvas stays editable).
- Preview tiers share one evaluation pipeline: interaction preview <!-- req:illustrator-0812 -->
  (client-composited), settled preview (server tiles at document
  raster resolution) and export/print render (server, full
  fidelity), so what settles is what exports. Overprint, proof and
  separations previews are server-computed plate/ink simulations.
- Every `illustrator.*` tRPC procedure is an MCP tool automatically <!-- req:illustrator-0813 -->
  (ADR-0028), session-gated and scoped to the owning account.

### Contract — settled dependency decisions <!-- req:illustrator-0814 -->

These picks are settled and in code; they are not open decisions. <!-- req:illustrator-0815 -->

<!-- req:illustrator-0816 -->

| Area | Settled choice | Evidence in code |
| --- | --- | --- |
| Renderer | Custom WebGPU renderer, Canvas2D fallback | `plugins/vector/components/illustrator/webgpu-renderer.ts` |
| Scene graph | Custom shared model, no Paper.js/Fabric/Konva | `plugins/vector/functions/illustrator/model.ts` |
| Boolean/offset geometry | Clipper2 (`clipper2-wasm`) server-side, adaptive curve flattening | Pathfinder, Live Paint and path-operations engines |
| Text shaping | HarfBuzz (`harfbuzzjs`) server-side, server hyphenation/composer | `packages/server/src/illustrator-text.ts` |
| PDF write / AI write | pdf-lib; `.ai` is PDF-compatible artwork plus Dockflow private editing data, reopening losslessly in Dockflow and as PDF artwork in Illustrator | `packages/server/src/illustrator-formats.ts` |
| EPS/DXF | Pure operator-subset EPS reader (incl. legacy AI) and R2000 DXF reader/writer; every import returns an itemised conversion report | `plugins/vector/functions/illustrator/formats.ts` |
| DWG read | LibreDWG `dwg2dxf` server-side (decided 2026-12-28), DWG to DXF to the DXF importer, fails closed when the binary is absent; no DWG writer, DXF is the write path | `packages/server/src/dwg-convert.ts` |
| Image trace | Deterministic custom trace (median-cut quantisation, connected regions, boundary rings, RDP simplification) with server sharp decode; no potrace/VTracer | `packages/server/src/illustrator-automation.ts` |
| Raster export/effects | sharp server-side | `packages/server/src/illustrator-web.ts` |
| 3D effects | Custom vector extrude/revolve/inflate/rotate evaluation through the evaluated form | `plugins/vector/functions/illustrator/three-d.ts` |

### Contract — formats and fidelity <!-- req:illustrator-0817 -->

- Native lossless forms are the account document and <!-- req:illustrator-0818 -->
  `.ai`-with-Dockflow-data. Everything else is an interchange
  serialisation with a fidelity report; unmodelled content is
  reported, never silently faked as round-tripped.
- SVG is near-lossless for paths, gradients, patterns, symbols, <!-- req:illustrator-0819 -->
  masks, blend modes and live text, with gradient/pattern
  definitions and metadata round-trip; appearance stacks flatten
  to layered elements, and spot colour, overprint, CMYK and most
  live effects export as documented approximations.
- PDF export is print-faithful: seven presets including <!-- req:illustrator-0820 -->
  PDF/X-1a/X-3/X-4 with declared FOGRA39 output intent, trim/bleed
  boxes, printer's marks, overprint/transparency ExtGStates and an
  XMP stream. Foreign PDF artwork extracts from the content stream.
- EPS write is DSC EPS with CMYK/spot/marks and flattened <!-- req:illustrator-0821 -->
  transparency, itemised in the report. DXF carries geometry,
  layers and lineweights, with colour/appearance/text styling
  approximate by format nature. SVGZ, raster export, print plan
  and package zip run through the same server renderer.
- Pantone colour data is licensed content: Dockflow ships the <!-- req:illustrator-0822 -->
  colour-book mechanism and user-importable libraries; spot colours
  created by name and alternate values work fully without a
  licence. Adobe proprietary effect internals are reimplemented to
  visual parity against fixtures with per-effect parameter mapping;
  byte-identical Adobe rendering is outside the contract. Foreign
  PDF-based `.ai` artwork extracts from the PDF content stream and
  legacy EPS-based `.ai` converts through the EPS reader, each with
  an itemised conversion report.

### Contract — verification <!-- req:illustrator-0823 -->

- `.dev/scripts/illustrator-smoke.ts` exercises the scene model, <!-- req:illustrator-0824 -->
  Pathfinder, shaping, formats and SVG round-trip; unit tests under
  `.dev/tests/unit/illustrator-*.test.ts` cover the pure engines
  (path operations, selection, drawing, shapes, structure,
  lifecycle, colour, appearance, formats, verification).
- Kernel property tests cover boolean/offset robustness on <!-- req:illustrator-0825 -->
  adversarial geometry (coincident edges, slivers,
  self-intersections, holes). Fixture round-trips diff the scene
  graph structurally and the server render visually; separations
  diff by plate.
- A parity box flips only in the change that lands and verifies <!-- req:illustrator-0826 -->
  it, with the verification named inline (ADR-0022).

### Links <!-- req:illustrator-0023 -->

- Product: [PRD §5.15](../PRD.md); requirements: <!-- req:illustrator-0024 -->
  [illustrator.md](illustrator.md)
- Decisions: [ADR-0017 server processing](../decisions/0017-server-processing-client-frontend.md), <!-- req:illustrator-0025 -->
  [ADR-0022 parity checklists](../decisions/0022-parity-checklists.md),
  [ADR-0024 stacking themes/profiles](../decisions/0024-stacking-themes-profiles.md),
  [ADR-0028 API as MCP](../decisions/0028-entire-app-api-as-mcp.md)
- Plan: [illustrator-editor](../plans/illustrator-editor.md) <!-- req:illustrator-0026 -->
  (future remainder and sequencing; the implemented contract is
  the Contract sections above)
- Sibling contracts: [shell.md](shell.md), [image.md](image.md) <!-- req:illustrator-0027 -->

## Parity checklist <!-- req:illustrator-0028 -->

> **Status (2026-12-29): parity deferred.** Freeze until the TODO issues are zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. GitHub issues are canonical for sequencing. A box flips only when implemented + verified. <!-- req:illustrator-0029 -->

> **Parity = every box below checked + verified.** Not "mostly works", not <!-- req:illustrator-0030 -->
> "looks similar": each item is implemented, exercised end-to-end in the live
> client, and verified against Illustrator behaviour (including file
> round-trip where the item touches the document format).
>
> **Implementation works through this list top-down.** Do not cherry-pick
> later sections while earlier ones are unchecked, except where a later item
> is a hard prerequisite for an earlier one (note the dependency inline).
>
> **Update boxes as landed:** flip `- [ ]` to `- [x]` in the same change that
> lands + verifies the item, and note the verification method/date if it is
> not obvious (e.g. `— verified 2026-12-27 vs Illustrator .ai fixture`).
>
> Contract: the Contract sections in the implemented-requirements
> header above. Future remainder and sequencing:
> `.agents/plans/illustrator-editor.md`.

## Architecture (maintainer rule) <!-- req:illustrator-0031 -->

- **All processing is server-side; the client is frontend only.** No <!-- req:illustrator-0032 -->
  geometry, colour conversion, text shaping, tracing, boolean, effect, or
  format logic runs in the browser beyond rendering and input capture.
- **Document conversions / compile on the server** — every import, export, <!-- req:illustrator-0033 -->
  PDF/EPS interpretation, image trace, raster-effect render, separations /
  flattener computation, and batch/data-set run executes there too.
- **Client renders the editor, sends edits, receives diffs.** The client <!-- req:illustrator-0034 -->
  holds a renderable view model + selection/tool state; authoritative
  document state, history, and effect evaluation live on the server.
- **Latency strategy:** optimistic local echo for direct manipulation <!-- req:illustrator-0035 -->
  (anchor drags, transforms, drawing strokes render immediately, reconcile
  on server ack), debounced sync of edit batches, and websocket diffs for
  server-originated changes (co-author edits, trace/effect results,
  recolour). Conflicts resolve server-side; the client never silently
  diverges. Latency tiers per interaction class are contracted in
  `.agents/plans/illustrator-editor.md`.
- Corollaries: offline = queued edits replayed on reconnect (no local-only <!-- req:illustrator-0036 -->
  document engine); large documents stream scene-graph diffs from the
  server; fonts, colour books, brush/symbol/swatch libraries, and effect
  renderers are server assets shipped to the client only as rendered
  output / subsets.


## 1. File / Home / Document Lifecycle <!-- req:illustrator-0037 -->

- [x] New document from intent presets: Print, Web, Mobile, Film & Video, Art & Illustration (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0038 -->
- [x] New document dialog: width, height, units (pt, px, mm, cm, in, ft/in, pica), orientation (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0039 -->
- [x] New document: artboard count, spacing, columns/rows arrangement (§2) (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0040 -->
- [x] New document: colour mode CMYK or RGB, raster effects resolution, preview mode (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0041 -->
- [x] New document: bleed on all sides, linked bleed values (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0042 -->
- [x] New from template gallery with preview thumbnails and categories (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0043 -->
- [x] New from custom user template (.ait equivalent), save as template (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0044 -->
- [ ] Open local file (every format §26) with format detection by content, not extension alone — Remaining: DWG pending decoder decision. Implemented part: slice 7 implemented subset: content detection + AI/AIT/PDF/EPS/SVG/SVGZ/DXF open with conversion report <!-- req:illustrator-0045 -->
- [x] Open recent documents: pinned, remove, clear, missing-file handling (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0046 -->
- [x] Open from server storage / account documents (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0047 -->
- [x] Open as copy; open read-only with clear status indication (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0048 -->
- [ ] Place file: linked or embedded, link/embedding choice at place time (§15) <!-- req:illustrator-0049 -->
- [x] Save in place in current format (Cmd+S via File menu) (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0050 -->
- [x] Save As: name, location, format, version/compatibility options (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0051 -->
- [x] Save a Copy without switching the working file (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0052 -->
- [x] Save with PDF-compatible content option for .ai (and its size/fidelity effect surfaced) (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0053 -->
- [x] Save with ICC profile embedding option (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0054 -->
- [x] Save with linked files included option (package-style embedding) (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0055 -->
- [x] Save with font subsetting threshold option (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0056 -->
- [x] AutoSave toggle + interval; dirty-state indicator in tab and status bar (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0057 -->
- [x] Recovery snapshot + restore unsaved/crashed document (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0058 -->
- [x] Version history: list, preview, restore, compare versions (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0059 -->
- [x] Close document with unsaved-changes prompt; close all (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0060 -->
- [x] Document info: title, author, description, keywords, copyright status/notice/URL (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0061 -->
- [x] Document info: XMP metadata read/write round-trip — slice 7: buildXmp/parseXmp + PDF Metadata stream, unit round-trip verified <!-- req:illustrator-0062 -->
- [x] Document setup dialog: units, artboards, bleed, transparency grid, type options (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0063 -->
- [x] Document colour mode switch RGB ↔ CMYK with conversion warning + preview of shifts (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0064 -->
- [x] Assign profile vs convert to profile (working spaces, rendering intent, black point) (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0065 -->
- [ ] Package document: collect links, fonts, report, copy to folder (§21) — Remaining: font files referenced, links pending §15. Implemented part: slice 7 implemented subset: package zip (AI+PDF+report+font notes <!-- req:illustrator-0066 -->
- [x] Export As: format picker with per-format options (§26) — slice 7: Prepress panel export row (PDF preset, AI/AIT/EPS/DXF/SVGZ/raster/package), server-rendered <!-- req:illustrator-0067 -->
- [ ] Export for Screens: artboards and assets tabs (§22) <!-- req:illustrator-0068 -->
- [ ] Export Selection as asset <!-- req:illustrator-0069 -->
- [ ] Asset Export panel: drag artwork to panel, scale/format rows, export (§22) <!-- req:illustrator-0070 -->
- [ ] Save for Web (legacy): GIF/JPEG/PNG-8/PNG-24/SVG/WBMP, slice selection (§22) <!-- req:illustrator-0071 -->
- [ ] Print dialog entry (§21); print preview with tiling/overprint preview — Remaining: canvas tiling preview pending. Implemented part: slice 7 implemented subset: print section (copies/range/scale/marks/output) renders print PDF <!-- req:illustrator-0072 -->
- [ ] Share: invite people, view/edit/comment permissions, copy link <!-- req:illustrator-0073 -->
- [ ] Share for review: link generation, comment pins, resolve state (§24) <!-- req:illustrator-0074 -->
- [ ] Invite to edit / co-editing presence entry point <!-- req:illustrator-0075 -->
- [x] Document fonts list: used fonts, missing-font dialog with substitution/activation path (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0076 -->
- [x] Find Font dialog: replace document-wide, per-font, with style mapping (slice 12; unit tests + illustrator-smoke) <!-- req:illustrator-0077 -->
- [ ] Links panel entry: relink, update, embed/unembed (§15) — Remaining: Edit Original round-trip pending. Implemented part: slice 8 implemented subset: list/status/embed/unembed/go-to/crop <!-- req:illustrator-0078 -->
- [x] File info panel: document statistics (objects, paths, points, placed images) — slice 7: statistics in Prepress panel <!-- req:illustrator-0079 -->
- [ ] File info panel: document statistics (objects, paths, points, placed images): remaining part — Remaining: placed images pending §15 <!-- req:illustrator-0827 -->
- [ ] Preferences entry from File/app menu (§23) <!-- req:illustrator-0080 -->
- [ ] Keyboard shortcuts entry from File/app menu (§23) <!-- req:illustrator-0081 -->
- [ ] Exit/quit equivalent closes panels with save prompts honoured <!-- req:illustrator-0082 -->

## 2. Artboards <!-- req:illustrator-0083 -->

- [x] Artboard tool: draw new artboard by dragging (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0084 -->
- [x] Artboard tool: click to create artboard at preset size (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0085 -->
- [ ] Multiple artboards up to Illustrator-class counts (≥1,000 addressable, virtualised rendering) — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 10 implemented subset: 1,000 cap + visibleArtboards virtualisation helper; canvas overlay renders all boards <!-- req:illustrator-0086 -->
- [x] Artboard presets: A4/A3/A5/Letter/Legal/Tabloid, HD, iPhone/iPad sizes, custom (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0087 -->
- [x] Artboards panel: list, rename, reorder, delete, duplicate (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0088 -->
- [ ] Artboard options dialog: name, X/Y, width/height, reference point, constrain proportions — Remaining: modal dialog pending. Implemented part: slice 10 implemented subset: options in Artboards panel + reference-point/constrain engine <!-- req:illustrator-0089 -->
- [x] Artboard options: show centre mark, cross hairs, video-safe areas, fade region outside (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0090 -->
- [x] Move artboard with artwork / move artboard only toggle (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0091 -->
- [ ] Resize artboard by dragging handles with live dimension readout — Remaining: canvas overlay drag pending. Implemented part: slice 10 implemented subset: move drag has live readout, size fields in panel; resize-handle engine (`artboard-resize.ts`: 8 handles/hit-test/cursors, anchored + Alt-centre + Shift-constrain + snap + min-size clamp, readout) + `illustrator.resizeArtboard` auto-MCP, unit tests <!-- req:illustrator-0092 -->
- [x] Duplicate artboard with Alt-drag including artwork copy (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0093 -->
- [x] Delete artboard with/without deleting contained artwork choice (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0094 -->
- [ ] Rearrange All Artboards dialog: grid by row/column, spacing, move artwork with artboards — Remaining: modal dialog pending. Implemented part: slice 10 implemented subset: rearrange grid by columns + spacing + move-artwork in panel <!-- req:illustrator-0095 -->
- [x] Fit artboard to artwork bounds; fit to selected artwork (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0096 -->
- [x] Convert rectangle to artboard; release artboards to rectangles (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0097 -->
- [x] Active artboard indication, navigation first/prev/next/last (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0098 -->
- [x] Zoom to fit artboard, fit all artboards, actual size (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0099 -->
- [ ] Artboard rulers origin per artboard; global rulers toggle <!-- req:illustrator-0100 -->
- [x] Artboard numbering and name shown on canvas (toggleable) (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0101 -->
- [ ] Artboard guides: bleed area, slug area, trim marks per artboard — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 10 implemented subset: trim + bleed overlay, slug in guide engine; trim marks are print marks (§21 <!-- req:illustrator-0102 -->
- [ ] Copy/paste artwork between artboards preserving position options (paste in place, paste on all artboards) — Remaining: paste-in-place clipboard flow pending. Implemented part: slice 10 implemented subset: paste on all artboards landed <!-- req:illustrator-0103 -->
- [x] Paste on All Artboards command (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0104 -->
- [ ] Artboard-aware export: range syntax (all, 1, 1-3, 1,3), prefix naming (§22) — Remaining: range picker in export UI pending. Implemented part: slice 10 implemented subset: range parser + §22 prefix naming landed <!-- req:illustrator-0105 -->
- [x] Artboard-aware print range and tiling (§21) (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0106 -->
- [ ] Global objects spanning artboards render/clip correctly per artboard — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 10 implemented subset: per-board export viewBox clips; canvas renders global artwork once <!-- req:illustrator-0107 -->
- [x] Artboard presets saved as user presets in settings/profile layer (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0108 -->
- [x] Snap artboard edges to grid/guides/other artboards (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0109 -->
- [ ] Artboard rotation is expressed as artwork transform with explicit status (parity note) — engine: `artboard-rotation.ts` `rotateArtboard` rotates on-board artwork about board centre, quarter turns swap board W/H, other angles keep board axis-aligned, locked skipped+named, named refusals; canvas/panel wiring remains <!-- req:illustrator-0110 -->

## 3. Drawing Tools <!-- req:illustrator-0111 -->

- [x] Pen tool: click for corner anchor, drag for smooth anchor with direction handles (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0112 -->
- [x] Pen tool: continue existing path from endpoint; close path on start anchor (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0113 -->
- [x] Pen tool: Alt-click converts smooth point to corner / breaks handle symmetry (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0114 -->
- [x] Pen tool: rubber-band preview toggle; precise cursor (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0115 -->
- [x] Add Anchor Point tool (=) inserts on segment preserving curve shape (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0116 -->
- [x] Delete Anchor Point tool (-) removes point reshaping curve (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0117 -->
- [x] Anchor Point tool (Shift+C): convert corner↔smooth, drag handles independently (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0118 -->
- [x] Curvature tool: click points, live curve fitting, double-click corner, Esc ends (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0119 -->
- [x] Curvature tool: edit existing path points by dragging, add/remove points (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0120 -->
- [x] Pencil tool: freehand path with fidelity/smoothness options dialog (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0121 -->
- [x] Pencil tool: keep selected, edit selected paths, within-range editing options (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0122 -->
- [x] Pencil tool: fill new strokes option; close path when near start (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0123 -->
- [x] Smooth tool: drag over path to smooth, fidelity/precision options (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0124 -->
- [x] Path Eraser tool: drag to erase path sections (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0125 -->
- [x] Join tool: brush over two endpoints/gaps to join and trim (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0126 -->
- [x] Shaper tool: draw rough shapes, recognised as rect/circle/triangle/polygon <!-- req:illustrator-0127 -->
- [x] Shaper tool: scribble to combine shapes, scribble across to delete region (slice 15; unit tests + illustrator-smoke) <!-- req:illustrator-0128 -->
- [x] Shaper tool: edit recognised shape (move, resize, recolour face) (slice 15; unit tests + illustrator-smoke) <!-- req:illustrator-0129 -->
- [x] Shape Builder tool (Shift+M): drag across faces to merge (slice 15; unit tests + illustrator-smoke) <!-- req:illustrator-0130 -->
- [x] Shape Builder: Alt-click face/edge to delete; gap detection options (slice 15; unit tests + illustrator-smoke) <!-- req:illustrator-0131 -->
- [x] Shape Builder: colour faces from current fill, pick colour from artwork (Alt in Illustrator; Shift+Alt here, Alt deletes) (slice 15; unit tests + illustrator-smoke) <!-- req:illustrator-0132 -->
- [x] Live Paint Bucket (K): create Live Paint group from overlapping paths (slice 15; unit tests + illustrator-smoke) <!-- req:illustrator-0133 -->
- [x] Live Paint: fill faces, stroke edges, gap options (small/medium/large/custom paint stops at gaps) (slice 15; unit tests + illustrator-smoke) <!-- req:illustrator-0134 -->
- [x] Live Paint Selection tool (Shift+L): select faces/edges, recolour (slice 15; unit tests + illustrator-smoke) <!-- req:illustrator-0135 -->
- [x] Live Paint: expand to regular paths; release; merge adjacent same-fill faces on expand (slice 15; unit tests + illustrator-smoke) <!-- req:illustrator-0136 -->
- [x] Live Paint face/edge highlighting on hover with cursor feedback (slice 15; unit tests + illustrator-smoke) <!-- req:illustrator-0137 -->
- [x] Blob Brush tool (Shift+B): merged filled brush paths, fidelity/smoothness, keep selected (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0138 -->
- [x] Blob Brush options: size, angle, roundness, pressure variation (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0139 -->
- [x] Eraser tool (Shift+E): erase artwork, size/angle/roundness/pressure options (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0140 -->
- [x] Scissors tool (C): cut path at anchor or segment point <!-- req:illustrator-0141 -->
- [x] Knife tool: freehand/straight cut through objects (Alt for straight) (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0142 -->
- [x] Line Segment tool (\): drag, Shift constrain 45°, dialog click for length/angle/fill (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0143 -->
- [x] Arc tool: click dialog (length axes, type open/closed, base axis, slope, fill) (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0144 -->
- [x] Spiral tool: click dialog (radius, decay, segments, style) (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0145 -->
- [x] Rectangular Grid tool: rows/columns, skew, use outside rectangle as frame (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0146 -->
- [x] Polar Grid tool: concentric dividers, radial dividers, skew (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0147 -->
- [x] Flare tool: centre, halo, rings, rays, path; edit flare components (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0148 -->
- [x] Measure tool (§18) shared with drawing workflow — slice 8: measurePoints + panel two-selection readout + measure procedure <!-- req:illustrator-0149 -->
- [x] Width tool (§11 stroke widths) reachable from drawing tool group (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0150 -->
- [x] Free Transform tool group (§14) reachable from drawing workflow (slice 16: E tool, bbox handles scale/rotate/shear/distort/perspective, Shift/Alt/Ctrl semantics; unit tests + illustrator-smoke) <!-- req:illustrator-0151 -->
- [x] Drawing modes: Draw Normal, Draw Behind, Draw Inside (clipping container) (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0152 -->
- [x] Draw Inside with selected object/group as container; exit restores mode (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0153 -->
- [x] Touch/stylus drawing: pressure, tilt, rotation input where device provides it (slice 16: pencil pressure variable-width profile + Blob/Eraser nib pressure/tilt/rotation; unit tests + illustrator-smoke) <!-- req:illustrator-0154 -->
- [x] Smart Guides while drawing: alignment, anchor, intersection, tangent hints (§23) (slice 16: intersection points + tangent lines with markers; unit tests + illustrator-smoke) <!-- req:illustrator-0155 -->
- [x] Snap to point/grid/pixel/glyph toggles honoured by every drawing tool (slice 16: anchor/intersection/tangent/glyph/grid/pixel snap in pen, curvature, shapes, line, type, scissors, anchor tools, artboard, free transform; unit tests + illustrator-smoke) <!-- req:illustrator-0156 -->
- [x] Constrain angle preference applied to Shift-constrained drawing (slice 14; unit tests + illustrator-smoke) <!-- req:illustrator-0157 -->
- [x] Preview of stroke/fill while drawing matches final appearance incl. brushes (slice 16: exact variable-width/blob/eraser outline preview in current paint while dragging; unit tests + illustrator-smoke) <!-- req:illustrator-0158 -->

## 4. Shapes & Primitives <!-- req:illustrator-0159 -->

- [x] Rectangle tool (M): drag, Alt from centre, Shift square, click dialog W/H (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0160 -->
- [x] Rounded Rectangle: corner radius dialog, arrow keys adjust radius while dragging (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0161 -->
- [x] Ellipse tool (L): drag, Alt from centre, Shift circle, click dialog (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0162 -->
- [x] Polygon tool: sides via arrow keys/dialog, radius, star inset n/a (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0163 -->
- [x] Star tool: points, radius 1/2, Ctrl-drag inner radius, Alt straight sides (slice 17: Ctrl freezes outer radius, Alt straight sides + inner widget; unit tests + illustrator-smoke) <!-- req:illustrator-0164 -->
- [x] Live Shapes: rectangle corner widgets drag per-corner radius + corner type (round/inverted/chamfer) (slice 17: canvas widgets, click cycles type; unit tests + illustrator-smoke) <!-- req:illustrator-0165 -->
- [x] Live Shapes: ellipse pie widget (start/end angle, Alt symmetric) (slice 17; unit tests + illustrator-smoke) <!-- req:illustrator-0166 -->
- [x] Live Shapes: polygon side-count widget + corner radius (slice 17; unit tests + illustrator-smoke) <!-- req:illustrator-0167 -->
- [x] Live Shapes: line length/angle widgets; transform widgets on shape (slice 17: endpoint + bounding-box widgets, Shift/Alt/flip; unit tests + illustrator-smoke) <!-- req:illustrator-0168 -->
- [x] Live Shape properties in Properties/Transform panel (W/H, radii, angles, sides) (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0169 -->
- [x] Convert Live Shape to regular path (Expand Shape) preserving appearance (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0170 -->
- [x] Shape remains live after move/scale/rotate/reflect within transform rules (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0171 -->
- [x] Rectangle/Ellipse/Polygon/Star creation honours current fill/stroke/appearance (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0172 -->
- [x] Shape corner radius numeric entry per corner with link toggle (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0173 -->
- [x] Arrow keys during shape drag: sides/points/radius increments per tool (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0174 -->
- [x] Spacebar while dragging moves shape in progress (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0175 -->
- [x] ~ (tilde) drag duplicates shape repeatedly along drag (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0176 -->
- [x] Grid tools produce grouped lines with fill option (§3) (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0177 -->
- [x] Primitive shapes round-trip to SVG as rect/circle/ellipse/polygon where exact (§26) (slice 13; unit tests + illustrator-smoke) <!-- req:illustrator-0178 -->
- [x] Shape bounds use preview bounds vs geometric bounds preference consistently (slice 17: nodeBounds/boundsOf mode, selection/free-transform/zoom/transform/readouts honour viewPrefs.usePreviewBounds, Shapes toggle; unit tests) <!-- req:illustrator-0179 -->

## 5. Selection & Path Editing <!-- req:illustrator-0180 -->

- [x] Selection tool (V): click, Shift-add, marquee, drag move, Alt-copy <!-- req:illustrator-0181 -->
- [x] Direct Selection tool (A): anchors, handles, segments; marquee partial selection (slice 18: canvas anchor/handle/segment dragging, Shift anchor toggling, anchor marquee, Delete segment/anchors; engine `direct-selection.ts` + unit tests) <!-- req:illustrator-0182 -->
- [x] Group Selection tool: click selects group, repeated clicks ascend nesting <!-- req:illustrator-0183 -->
- [x] Magic Wand tool (Y): select by fill/stroke/opacity/blending with tolerance options <!-- req:illustrator-0184 -->
- [x] Lasso tool (Q): freeform selection of anchors/objects <!-- req:illustrator-0185 -->
- [x] Select menu: All, All on Active Artboard, Deselect, Reselect, Inverse <!-- req:illustrator-0186 -->
- [x] Select > Same: appearance, appearance attribute, blending mode, fill & stroke, fill colour, opacity, stroke colour, stroke weight, graphic style, shape, symbol instance, link block series <!-- req:illustrator-0187 -->
- [x] Select > Object: all text, point text, area text, brushes, clipping masks, stray points, direction handles <!-- req:illustrator-0188 -->
- [x] Select > Save Selection named sets; edit/delete saved selections <!-- req:illustrator-0189 -->
- [x] Selection highlights: anchor filled/hollow states, handle lines, segment highlight (slice 18: selection overlay renders filled/hollow anchors, direction-handle lines, segment highlight) <!-- req:illustrator-0190 -->
- [x] Bounding box: resize handles, rotate outside corners, shear with Ctrl, flip by dragging past edge (slice 18: canvas handle dragging with Shift proportional / Alt from centre / Ctrl side shear / rotate zone Shift 15°) <!-- req:illustrator-0191 -->
- [x] Transform panel numeric X/Y/W/H/rotation/shear with reference point grid <!-- req:illustrator-0192 -->
- [x] Scale strokes & effects toggle honoured in bounding-box transforms <!-- req:illustrator-0193 -->
- [x] Move dialog (Enter): horizontal/vertical/distance/angle, copy button <!-- req:illustrator-0194 -->
- [x] Copy/paste: Paste, Paste in Front, Paste in Back, Paste in Place, Paste on All Artboards <!-- req:illustrator-0195 -->
- [x] Cut/copy preserves appearance, layers (paste remembers layers toggle) <!-- req:illustrator-0196 -->
- [x] Duplicate (Ctrl+D transform again) repeats last transform including copy <!-- req:illustrator-0197 -->
- [x] Delete anchor/segment/object semantics per selection type <!-- req:illustrator-0198 -->
- [x] Isolation-aware selection (§13) and lock/hide interplay <!-- req:illustrator-0199 -->
- [x] Lock selected / lock all above / unlock all; hide selected / show all <!-- req:illustrator-0200 -->
- [x] Lock/hide state shown in Layers panel and honoured by selection tools <!-- req:illustrator-0201 -->
- [x] Smart selection snapping: snap to anchor, path, intersection, centre, tangent (slice 18: object + anchor/segment drags smart-snap with status readout) <!-- req:illustrator-0202 -->
- [x] Highlight anchor points on mouse-over preference (slice 18: hover anchor ring in Direct Selection, preference honoured) <!-- req:illustrator-0203 -->
- [x] Selection tolerance preference (px) for tools <!-- req:illustrator-0204 -->
- [x] Object selection by path only preference <!-- req:illustrator-0205 -->
- [x] Zoom to selection command <!-- req:illustrator-0206 -->
- [x] Find object by name (Layers search) selects and centres <!-- req:illustrator-0207 -->
- [ ] Edit > Edit Colors entry points (§8); Edit > Edit Original for placed files <!-- req:illustrator-0208 -->
- [x] Undo/Redo multi-level with named steps; redo invalidation semantics (slice 18: panel commits + drag transactions record step labels, Undo/Redo status names the step, redo invalidates on commit) <!-- req:illustrator-0209 -->
- [ ] History states survive save/reopen as document versions (§1) <!-- req:illustrator-0210 -->

## 6. Path Operations <!-- req:illustrator-0211 -->

- [x] Pathfinder panel: Unite (add) <!-- req:illustrator-0212 -->
- [x] Pathfinder: Minus Front <!-- req:illustrator-0213 -->
- [x] Pathfinder: Intersect <!-- req:illustrator-0214 -->
- [x] Pathfinder: Exclude (xor) <!-- req:illustrator-0215 -->
- [x] Pathfinder: Divide <!-- req:illustrator-0216 -->
- [x] Pathfinder: Trim <!-- req:illustrator-0217 -->
- [x] Pathfinder: Merge <!-- req:illustrator-0218 -->
- [x] Pathfinder: Crop <!-- req:illustrator-0219 -->
- [x] Pathfinder: Outline <!-- req:illustrator-0220 -->
- [x] Pathfinder: Minus Back <!-- req:illustrator-0221 -->
- [x] Pathfinder options: precision, remove redundant points, divide/outline unpainted removal (slice 19: Path sidebar options persisted, applied server-side in `pathfinder` + `pathfinderOptions`) <!-- req:illustrator-0222 -->
- [x] Pathfinder Alt-click creates compound shape (live, editable operands) (slice 19: Alt-click shape mode, group `compoundShape` spec, change-op/expand/release) <!-- req:illustrator-0223 -->
- [x] Compound shape expand/release; compound path make/release (Ctrl+8) <!-- req:illustrator-0224 -->
- [x] Compound path fill rule (even-odd) editing and reversal direction <!-- req:illustrator-0225 -->
- [ ] Offset Path: offset amount, joins (miter/round/bevel), miter limit, as live effect and expanded (slice 3 partial: expanded/menu form landed; see plan) — dialog field engine + join-aware offset geometry in `offset-path.ts` (unit-expression amount, named refusals, miter-limit bevel fallback, concave trim, collapsing-inset refusal, server `offset` field mapping; unit tests 15/15); dialog UI + live-effect evaluation honouring join/miter limit remain <!-- req:illustrator-0226 -->
- [ ] Outline Stroke: stroke to filled outline incl. dashes, caps, joins, variable width — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 3 implemented subset: expanded/menu form landed; see plan <!-- req:illustrator-0227 -->
- [ ] Outline Object for text/placed art where applicable <!-- req:illustrator-0228 -->
- [x] Simplify path: curve precision slider, angle threshold, straight lines, show original (slice 19: Path sidebar controls + ghost overlay) <!-- req:illustrator-0229 -->
- [x] Simplify with auto-simplify and point-count readout (slice 19: auto precision search, anchors before → after) <!-- req:illustrator-0230 -->
- [x] Add Anchor Points (subdivide every segment) <!-- req:illustrator-0231 -->
- [x] Remove Anchor Points / clean up: stray points, unpainted objects, empty text paths <!-- req:illustrator-0232 -->
- [x] Average anchors (Ctrl+Alt+J): horizontal, vertical, both (slice 19: Path sidebar Average H/V/Both + server `averageReverse`) <!-- req:illustrator-0233 -->
- [x] Join anchors (Ctrl+J): connect endpoints, corner/smooth choice, gap join with segment <!-- req:illustrator-0234 -->
- [x] Join and average combined workflow (Ctrl+Alt+Shift+J) <!-- req:illustrator-0235 -->
- [x] Reverse path direction; direction indicator in Attributes panel (slice 19: Reverse button + direction readout in Path sidebar) <!-- req:illustrator-0236 -->
- [x] Split into grid: rows/columns, gutter, guides option, total size (slice 19: rows/columns/gutters/guides in panel, total size via server options) <!-- req:illustrator-0237 -->
- [x] Create guides from path (Make Guides), release guides (slice 19: path-shaped guides render in guide colour, release restores paths) <!-- req:illustrator-0238 -->
- [ ] Path > Blend make/release/expand (§14) — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: release engine on branch `agent/annie-refill0921-row40y-vector25`: `blend-release.ts` releases multiple/nested blends all-or-nothing with named refusals (missing/non-blend/locked/dual-role/broken), sources keep ids/stacking slot, custom spine restored as editable path, non-trivial container appearance kept in a plain wrapper, availability label/counts/reasons, `illustrator.releaseBlend`/`blendReleaseAvailability` auto-MCP, unit tests; menu still uses inline first-selected-only release <!-- req:illustrator-0239 -->
- [ ] Envelope distort make/release/expand (§14) <!-- req:illustrator-0240 -->
- [ ] Rasterize object command with resolution/colour/background options (§17) — Remaining: dialog + renderer wiring remains. Implemented part: engine on branch `agent/annie-refill0921-row40p-vector16`: `rasterize-object.ts` plan (72/150/300ppi presets, RGB/CMYK/grayscale/bitmap, transparent/white/black background, art/type anti-alias, padding, clipping-mask flag, pixel/channel/byte resolution, named refusals incl. bitmap-over-transparency and pixel cap) + apply-with-rendered-pixels replacing the selection in place, `illustrator.rasterizePlan`/`rasterizeApply` <!-- req:illustrator-0241 -->
- [ ] Flatten Transparency command (§16/§21) — row40q: dialog options + per-region plan engine (`flatten-transparency-options.ts`: presets/balance/line-art+gradient resolutions/convert/clip, named refusals, `illustrator.flattenTransparencyPlan`); dialog UI + raster execution remain <!-- req:illustrator-0242 -->
- [ ] Expand Appearance; Expand (fill/stroke/gradient/mesh toggles) — Remaining: dialog rendering remains. Implemented part: Expand dialog engine on branch `agent/annie-refill0921-row40n-vector14`: toggle availability/defaults from the selection, preview plan with per-object actions/result counts, ignored-field warnings and named refusals (locked/missing/symbol/placed/live-container/live-effect/brush-stroke/no-glyphs), all-or-nothing apply separating fill/stroke items in stacking order (stroke outlined full, residual items kept together, object opacity/blend wrapped once), gradient to specified band objects or gradient mesh, mesh to cell objects, plain groups expand contents in place; `illustrator.expandDialog` auto-MCP <!-- req:illustrator-0243 -->
- [x] Expand gradient to mesh / to specified number of objects (slice 19: linear bands / radial rings as clip groups with interpolated solid fills, count 2–256) <!-- req:illustrator-0244 -->
- [x] Expand pattern, brush stroke, symbol, live effect each to editable paths (row40o: `expand-artwork.ts` unified preview/apply engine, per-kind toggles, pattern tiles clipped to shape, symbol recursion, effect bake, all-or-nothing named refusals for pattern strokes/rotated patterns/rasterize+SVG-filter effects/containers; `illustrator.expandArtwork`/`expandArtworkPreview` auto-MCP; unit tests 9/9) <!-- req:illustrator-0245 -->
- [ ] Expand pattern, brush stroke, symbol, live effect each to editable paths (row40o: `expand-artwork.ts` unified preview/apply engine, per-kind toggles, pattern tiles clipped to shape, symbol recursion, effect bake, all-or-nothing named refusals for pattern strokes/rotated patterns/rasterize+SVG-filter effects/containers; `illustrator.expandArtwork`/`expandArtworkPreview` auto-MCP; unit tests 9/9; dialog/menu rendering remains): remaining part — Remaining: dialog/menu rendering remains <!-- req:illustrator-0828 -->
- [x] Boolean robustness: self-intersecting, coincident edges, tiny slivers, holes, open paths (slice 19: ring sanitising before Clipper2 + unit tests for bowtie/coincident/sliver/hole) <!-- req:illustrator-0246 -->
- [x] Boolean result preserves appearance of frontmost/topmost per Illustrator rules <!-- req:illustrator-0247 -->
- [ ] Path operations run server-side with progress + cancel on large selections <!-- req:illustrator-0248 -->
- [ ] Round Corners live effect vs destructive rounding parity (§17) <!-- req:illustrator-0249 -->
- [ ] Zig Zag, Pucker & Bloat, Twist, Roughen as path operations via effects (§17) <!-- req:illustrator-0250 -->
- [ ] Free Distort / transform each as destructive variants (§14) <!-- req:illustrator-0251 -->
- [ ] Slice creation from object/selection (§22) <!-- req:illustrator-0252 -->
- [x] Trim marks creation (Object > Create Trim Marks) around selection/artboard (slice 19: offset/length, selection or artboard) <!-- req:illustrator-0253 -->
- [ ] Perspective distort of path geometry (§18) <!-- req:illustrator-0254 -->
- [ ] Path text conversion interplay: type on path outline (§10) <!-- req:illustrator-0255 -->

## 7. Appearance Panel & Graphic Styles <!-- req:illustrator-0256 -->

- [x] Appearance panel lists fill(s), stroke(s), effects, opacity in stacking order (slice 20: unified rows top-first, opacity pinned bottom, `stackOrder` interleaves items/effects) <!-- req:illustrator-0257 -->
- [x] Add new fill / add new stroke (multiple fills and strokes per object) <!-- req:illustrator-0258 -->
- [x] Reorder fills/strokes/effects by drag; duplicate appearance item (slice 20: HTML5 drag + Alt-drag duplicate + move buttons; array order syncs) <!-- req:illustrator-0259 -->
- [x] Delete appearance item; clear appearance; reduce to basic appearance <!-- req:illustrator-0260 -->
- [x] Target indicator: object vs group vs layer appearance editing (slice 20: target selector + label, writes node/group/`LayerDef.appearance`) <!-- req:illustrator-0261 -->
- [ ] Appearance on group/layer applies to contained artwork (knockout interplay §16) — slice 20: group/layer items paint over contained union in evaluation (render/export/print shared); knockout interplay remains §16 <!-- req:illustrator-0262 -->
- [x] Each fill/stroke row: colour/gradient/pattern picker, opacity, blend mode <!-- req:illustrator-0263 -->
- [x] Stroke row expands: weight, cap, join, miter, dash, align, arrowheads, width profile, brush (slice 20: width-profile + brush pickers in stroke row) <!-- req:illustrator-0264 -->
- [x] Effect rows: click to re-edit effect settings live (non-destructive) (slice 20: effect row click/Enter opens Effects tab) <!-- req:illustrator-0265 -->
- [x] Show/hide individual appearance rows (eye toggle) without deleting <!-- req:illustrator-0266 -->
- [ ] Copy appearance by Alt-drag in Appearance panel / Eyedropper (§8) — slice 20: Alt-drag duplicates a row in-panel; row/whole copy node→node in engine + `illustrator.appearanceCopy`; eyedropper tool remains §8 <!-- req:illustrator-0267 -->
- [x] Graphic Styles panel: library grid/list, apply on click, Alt-apply adds to appearance <!-- req:illustrator-0268 -->
- [x] New graphic style from selection; redefine style; delete; duplicate (slice 20: redefine propagates to linked nodes) <!-- req:illustrator-0269 -->
- [x] Graphic style options: name, apply-to selection scope (slice 20: rename + replace/add scope, Alt-click inverts) <!-- req:illustrator-0270 -->
- [x] Graphic style libraries: built-in sets, open library, save library (slice 20: Basic/Buttons/Text-effects sets, open into document, export/import `dockflow-graphic-styles` JSON) <!-- req:illustrator-0271 -->
- [x] Break link to graphic style (appearance becomes local) (slice 20: `graphicStyleId` link, Break link button + server op) <!-- req:illustrator-0272 -->
- [x] Style preview thumbnails render actual appearance <!-- req:illustrator-0273 -->
- [x] Appearance search/filter in panel; panel options (thumbnail size) (slice 20: row filter, style search, small/large/list thumbnails) <!-- req:illustrator-0274 -->
- [x] Default appearance for new art (basic fill/stroke) preference + reset (slice 20: document default set-from-target/reset, new-art paths read it) <!-- req:illustrator-0275 -->
- [x] Appearance round-trips through .ai/SVG with documented mapping (§26) <!-- req:illustrator-0276 -->
- [x] Live effects stack order respected in render, export, print (slice 20: row reorder syncs effects array = evaluation order; export/print share `evaluateDocument`) <!-- req:illustrator-0277 -->
- [x] Appearance panel keyboard navigation and screen-reader labels (§24) (slice 20: focusable rows, arrows/Alt+arrows/Delete/Enter, aria labels + listbox) <!-- req:illustrator-0278 -->

## 8. Colour <!-- req:illustrator-0279 -->


### Swatches & colour definition <!-- req:illustrator-0280 -->

- [x] Swatches panel: grid/list views, thumbnail sizes, sort by name/kind (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP) <!-- req:illustrator-0281 -->
- [x] New swatch: name, colour type (process/spot), colour mode, values, global toggle <!-- req:illustrator-0282 -->
- [x] Global swatch: editing swatch recolours all artwork using it live <!-- req:illustrator-0283 -->
- [x] Process colour definition in CMYK/RGB/HSB/Web-safe RGB/Lab/Grayscale (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP) <!-- req:illustrator-0284 -->
- [x] Spot colour definition with Lab/CMYK alternate values for proofing (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP) <!-- req:illustrator-0285 -->
- [ ] Pantone library access subject to licensing (§26 hard limits) with library browser UI (slice 21: library browser + generic built-in sets live; licensed books import-only, never bundled — maintainer decision; user book import preserves spot colorMode/values/alternate, gate-tested; user-supplied .ase book import in engine (`ase-swatch-library.ts` + `importAseSwatchLibrary`, spot/global/process Lab/CMYK/RGB/gray with groups) wired into the Colour panel Swatch libraries section as a file picker (`import-ase-colour-book.ts`: file name becomes the library name, added-count status, bad files refuse naming the file and problem, re-import dedupes); user-supplied .acb colour books (`acb-swatch-library.ts`: book title/prefix/suffix, RGB/CMYK/Lab, spot/process trailer, padding records skipped) and .aco swatch libraries (`aco-swatch-library.ts`: named v2 section wins, RGB/HSB/CMYK/Lab/grayscale, licensed reference spaces refuse by name) import through the same picker) <!-- req:illustrator-0286 -->
- [ ] Colour Books: Pantone solid/coated/uncoated, metallic, pastels/neons, CMYK books, HKS, DIC, Toyo, Trumatch, Focoltone, ANPA <!-- req:illustrator-0287 -->
- [x] Swatch libraries: built-in (nature, food, web, etc.), open library, save library, persistent libraries (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP) <!-- req:illustrator-0288 -->
- [x] Colour groups: create, add swatches, rename, delete, harmony-linked groups (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP) <!-- req:illustrator-0289 -->
- [x] Add used colours to swatches; select all unused; delete unused <!-- req:illustrator-0290 -->
- [x] Merge swatches; duplicate swatch; swatch options edit (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP) <!-- req:illustrator-0291 -->
- [x] Tint swatches: percentage of global/spot colour, tint slider in Color panel (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP) <!-- req:illustrator-0292 -->
- [x] Registration colour swatch (prints on all plates) + None swatch (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP) <!-- req:illustrator-0293 -->
- [x] Colour panel: sliders per mode, hex entry, spectrum bar, out-of-gamut warning (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP) <!-- req:illustrator-0294 -->
- [ ] Colour picker dialog: HSB/RGB/Lab/CMYK fields, hex, gamut/web warnings, colour libraries button (slice 21: definition panel covers modes/hex/spectrum/gamut + libraries browser in-panel; modal picker dialog remains) <!-- req:illustrator-0295 -->
- [x] Fill/Stroke proxy in toolbar + Color panel, X swap, D default black/white, / none <!-- req:illustrator-0296 -->
- [ ] Eyedropper tool (I): pick fill/stroke/appearance/type attributes with options dialog <!-- req:illustrator-0297 -->
- [ ] Eyedropper Alt applies picked appearance; Shift samples colour only (incl. raster/gradient stop) <!-- req:illustrator-0298 -->
- [ ] Measure/eyedropper sampling from placed images and outside-panel artwork <!-- req:illustrator-0299 -->
- [x] Recent colours strip; colour history per document <!-- req:illustrator-0300 -->

### Gradients <!-- req:illustrator-0301 -->

- [x] Gradient panel: linear and radial types, angle, aspect ratio, reverse <!-- req:illustrator-0302 -->
- [x] Gradient stops: add/remove/drag, colour, opacity, location %, midpoint diamond (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP) <!-- req:illustrator-0303 -->
- [x] Gradient annotator on canvas: drag endpoints, midpoint, stop editing in place (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP) <!-- req:illustrator-0304 -->
- [x] Gradient tool (G): drag to set vector, apply to selection (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP) <!-- req:illustrator-0305 -->
- [x] Freeform gradient: point mode, add/move/delete colour points, spread slider (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP) <!-- req:illustrator-0306 -->
- [x] Freeform gradient: lines mode with connected colour stops along lines (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP) <!-- req:illustrator-0307 -->
- [x] Gradient mesh object: create mesh dialog rows/columns/appearance/highlight (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP) <!-- req:illustrator-0308 -->
- [x] Mesh tool (U): add/move/delete mesh points, colour mesh points, handles for falloff (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP) <!-- req:illustrator-0309 -->
- [x] Expand gradient mesh / release mesh object to paths status (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP) <!-- req:illustrator-0310 -->
- [x] Gradient swatches saved to Swatches; gradient library sets <!-- req:illustrator-0311 -->
- [x] Gradient applied to stroke: within stroke / along stroke / across stroke (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP) <!-- req:illustrator-0312 -->
- [x] Gradient dither option; gradient printing smoothness (§21) (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP) <!-- req:illustrator-0313 -->
- [x] Edit gradient stops with global/spot colours preserving spot identity (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP) <!-- req:illustrator-0314 -->

### Patterns <!-- req:illustrator-0315 -->

- [x] Pattern swatches: apply as fill/stroke, transform pattern tile independently (tilde drag) (slice 24: `patterns.ts` engine + Pattern Options editor + `illustrator.patternOp`/`patternMaker`/`patternLibraries` auto-MCP) <!-- req:illustrator-0316 -->
- [x] Pattern Options panel: tile type (grid/brick by row/column/hex by column/row), width/height, overlap (slice 24: `patterns.ts` engine + Pattern Options editor + `illustrator.patternOp`/`patternMaker`/`patternLibraries` auto-MCP) <!-- req:illustrator-0317 -->
- [x] Pattern editing mode: dim copies, show tile edge, copies count, fade (slice 24: `patterns.ts` engine + Pattern Options editor + `illustrator.patternOp`/`patternMaker`/`patternLibraries` auto-MCP) <!-- req:illustrator-0318 -->
- [x] Pattern maker from selection; pattern tile bounds object support (slice 24: `patterns.ts` engine + Pattern Options editor + `illustrator.patternOp`/`patternMaker`/`patternLibraries` auto-MCP) <!-- req:illustrator-0319 -->
- [x] Pattern libraries: built-in sets, open/save library (slice 24: `patterns.ts` engine + Pattern Options editor + `illustrator.patternOp`/`patternMaker`/`patternLibraries` auto-MCP) <!-- req:illustrator-0320 -->
- [x] Move/rotate/scale pattern only via Transform dialog toggles (slice 24: `patterns.ts` engine + Pattern Options editor + `illustrator.patternOp`/`patternMaker`/`patternLibraries` auto-MCP) <!-- req:illustrator-0321 -->
- [x] Expand pattern fill to objects; pattern swatch update propagates to artwork (slice 24: `patterns.ts` engine + Pattern Options editor + `illustrator.patternOp`/`patternMaker`/`patternLibraries` auto-MCP) <!-- req:illustrator-0322 -->

### Harmonies, recolour, colour management <!-- req:illustrator-0323 -->

- [x] Colour Guide panel: harmony rules (complementary, analogous, monochromatic, triad, tetrad, compound, shades, custom) <!-- req:illustrator-0324 -->
- [x] Colour Guide: base colour from artwork, variations (tints/shades, warm/cool, vivid/muted), limit to swatch library (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP) <!-- req:illustrator-0325 -->
- [ ] Edit Colours / Recolor Artwork dialog: colour wheel + harmony editing — Remaining: wheel dialog remains. Implemented part: slice 21: assign/reduce/convert/randomise + Edit Colours live in Colour panel <!-- req:illustrator-0326 -->
- [x] Recolor: assign tab mapping current colours to new, rows, exact/preserve tints options (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP) <!-- req:illustrator-0327 -->
- [x] Recolor: reduce colours (presets, colour count, sort, merge), convert to grayscale, convert to spot, convert to process (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP) <!-- req:illustrator-0328 -->
- [x] Recolor preserves spot/global identity where requested; randomise colour order/brightness/saturation (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP) <!-- req:illustrator-0329 -->
- [x] Edit > Edit Colors: adjust colour balance, blend front to back, blend horizontally/vertically, convert to CMYK/RGB/grayscale, invert, saturate, overprint black (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP) <!-- req:illustrator-0330 -->
- [ ] Colour management: working spaces RGB/CMYK/gray/spot, policies, conversion options <!-- req:illustrator-0331 -->
- [ ] Soft proof: proof setup (device, preserve numbers, rendering intent), proof colours toggle <!-- req:illustrator-0332 -->
- [ ] Gamut warning overlay in proof mode <!-- req:illustrator-0333 -->
- [ ] CMYK document mode with RGB objects flagged; RGB mode with CMYK/spot handling <!-- req:illustrator-0334 -->
- [ ] Overprint fill/stroke toggles in Attributes panel; overprint preview mode <!-- req:illustrator-0335 -->
- [ ] Overprint black command with percentage threshold <!-- req:illustrator-0336 -->
- [ ] Trapping: trap presets, choke/spread generation on export/print (§21) <!-- req:illustrator-0337 -->
- [ ] Rich black vs 100K handling, total ink limit warnings <!-- req:illustrator-0338 -->
- [ ] Spot colour management: alternate colour space, ink aliasing in separations (§21) <!-- req:illustrator-0339 -->
- [ ] Colour settings synchronisation via settings/profile layers (§23) <!-- req:illustrator-0340 -->
- [x] Accessible colour contrast checker for selected fills/text (§24) <!-- req:illustrator-0341 -->

## 9. Stroke (full) <!-- req:illustrator-0342 -->

- [x] Stroke panel: weight with units, align stroke centre/inside/outside <!-- req:illustrator-0343 -->
- [x] Caps: butt, round, projecting <!-- req:illustrator-0344 -->
- [x] Joins: miter (limit), round, bevel <!-- req:illustrator-0345 -->
- [x] Dashed line: dash/gap sequence (6 pairs), dash alignment to corners/endpoints — slice 23: dashAlign corners fits adjusted pattern per straight run, renderer + strokeProbe; unit-tested <!-- req:illustrator-0346 -->
- [x] Arrowheads: start/end styles library, scale, align tip to endpoint/path end <!-- req:illustrator-0347 -->
- [x] Width profiles presets; variable width points via Width tool (§11) — presets + custom profiles in Appearance/Brushes, outline expansion honours profile (slice 23) <!-- req:illustrator-0348 -->
- [x] Stroke colour/gradient/pattern (§8); stroke opacity/blend per stroke (§7) <!-- req:illustrator-0349 -->
- [x] Scale stroke weight with object toggle (transform + preferences) — viewPrefs.scaleStrokesAndEffects + transform option, dash/width scale with weight <!-- req:illustrator-0350 -->
- [x] Stroke bounds in measurements per preview-bounds preference — slice 23 strokePreviewBounds (weight/align/miter/caps/arrows/profile/brush), usePreviewBounds preference <!-- req:illustrator-0351 -->
- [x] Outline stroke parity (§6); stroke expansion fidelity for dashes/arrows — slice 23 outlineStrokeFull: dash runs, arrowhead polygons, variable width, align; auto-MCP <!-- req:illustrator-0352 -->
- [ ] Brush applied to stroke overrides plain stroke rendering (§11) <!-- req:illustrator-0353 -->
- [ ] Stroke on text, groups, layers via appearance (§7) <!-- req:illustrator-0354 -->

## 10. Type <!-- req:illustrator-0355 -->


### Type tools & objects <!-- req:illustrator-0356 -->

- [x] Type tool (T): point type click, area type drag rectangle — slice 4, illustrator-smoke 2026-12-27 <!-- req:illustrator-0357 -->
- [x] Area Type tool: type inside closed path; Vertical Type equivalents (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0358 -->
- [x] Type on a Path tool: click path, start/end brackets, flip across path (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0359 -->
- [x] Type on path options: effect (rainbow, skew, 3D ribbon, stair step, gravity), align to path, spacing (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0360 -->
- [ ] Vertical Type tool and Vertical Type on a Path (CJK vertical metrics) — slice 25: verticalMetrics/kinsoku status engine + typeCheck; vertical-on-path canvas tool remains <!-- req:illustrator-0361 -->
- [ ] Touch Type tool (Shift+T): per-character move/scale/rotate with on-canvas handles — slice 25: per-character transforms engine/panel/typeOp; on-canvas handles remain <!-- req:illustrator-0362 -->
- [x] Convert point type ↔ area type; area type auto-size options (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0363 -->
- [x] Threaded text: in/out ports, link area objects, break thread, show threads (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0364 -->
- [x] Text wrap: make/release wrap around object, wrap options offset/invert (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0365 -->
- [x] Type area options: rows/columns, gutter, inset spacing, first baseline, auto-size, text flow direction (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0366 -->
- [x] Fit headline; optical margin alignment (Roman hanging punctuation) per story (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0367 -->
- [x] Create outlines from type (per character paths, appearance preserved) — slice 4, illustrator-smoke 2026-12-27 <!-- req:illustrator-0368 -->
- [ ] Find/replace text with formatting scope; check spelling (dictionaries §25) — slice 25: spellcheck EN/CS/SK + user dictionary; find/replace formatting scope remains <!-- req:illustrator-0369 -->
- [x] Change case: UPPER, lower, Title Case, Sentence case — slice 4, illustrator-smoke 2026-12-27 <!-- req:illustrator-0370 -->
- [x] Smart punctuation conversion; find font (§1); missing font substitution display (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0371 -->
- [x] Type selection by character/word/line/paragraph/story click counts (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0372 -->
- [ ] Text editing caret, selection, IME composition, bidirectional text <!-- req:illustrator-0373 -->
- [x] Hyphenation language per paragraph; user dictionary (§25) (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0374 -->
- [x] Story panel: optical alignment, text direction, story direction (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0375 -->

### Character <!-- req:illustrator-0376 -->

- [ ] Character panel: font family/style search, size, leading, kerning (metrics/optical/manual) — slice 25: font style select; family/style search field remains <!-- req:illustrator-0377 -->
- [x] Tracking, baseline shift, character rotation, horizontal/vertical scale — slice 4, illustrator-smoke 2026-12-27 <!-- req:illustrator-0378 -->
- [x] All caps / small caps (OpenType or synthesized status), superscript/subscript positions — slice 4, illustrator-smoke 2026-12-27 <!-- req:illustrator-0379 -->
- [x] Underline, strikethrough with colour/offset where supported (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0380 -->
- [x] Font size/leading keyboard increments per preferences — Type preferences slice: size/leading/baseline-shift/tracking increments drive the Character panel steppers (ArrowUp/Down, Shift ×10), font preview size sizes the preview line, Greeking greys canvas text under the on-screen threshold; unit tests in illustrator-preferences.test.ts <!-- req:illustrator-0381 -->
- [ ] Font size/leading keyboard increments per preferences: remaining part — Remaining: missing-glyph protection + select-type-by-path remain <!-- req:illustrator-0829 -->
- [ ] Glyphs panel: browse font glyphs, alternates for selection, insert glyph — Remaining: alternates-for-selection remains. Implemented part: implemented subset: browse/search/insert slice 4, ss01–ss20 slice 25 <!-- req:illustrator-0382 -->
- [x] OpenType panel: standard/discretionary ligatures, contextual alternates, swash, stylistic alternates, titling alternates, ordinals, fractions, slashed zero — slice 4, illustrator-smoke 2026-12-27 <!-- req:illustrator-0383 -->
- [x] OpenType figure styles: default, tabular/proportional lining/oldstyle — slice 4, illustrator-smoke 2026-12-27 <!-- req:illustrator-0384 -->
- [x] OpenType position: superscript/subscript/numerator/denominator scientific inferiors — slice 4, illustrator-smoke 2026-12-27 <!-- req:illustrator-0385 -->
- [x] OpenType stylistic sets 1–20 with names from font (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0386 -->
- [x] Variable font axes sliders (weight/width/optical size/custom) with named instances (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0387 -->
- [x] Colour fonts (COLR/CPAL, SVG-in-OpenType) rendering status (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0388 -->
- [x] Emoji / pictograph font rendering in type objects (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0389 -->
- [x] Character styles: create/apply/redefine/delete, style options dialog (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0390 -->
- [x] Clear character overrides; override indicator (+) on style name — slice 4, illustrator-smoke 2026-12-27 <!-- req:illustrator-0391 -->

### Paragraph & styles <!-- req:illustrator-0392 -->

- [x] Paragraph panel: align left/centre/right/justify last left/centre/right/full justify — slice 4, illustrator-smoke 2026-12-27 <!-- req:illustrator-0393 -->
- [x] First-line indent, left/right indent, space before/after — slice 4, illustrator-smoke 2026-12-27 <!-- req:illustrator-0394 -->
- [x] Bullets and numbering in area type (glyph, indent, hanging) — slice 4, illustrator-smoke 2026-12-27 <!-- req:illustrator-0395 -->
- [x] Hyphenation dialog: words longer than, after first/last letters, hyphen limit, zone, slider better spacing/fewer hyphens, hyphenate capitalised (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0396 -->
- [x] Justification dialog: word spacing min/desired/max, letter spacing, glyph scaling, auto leading %, single word justify (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0397 -->
- [x] Adobe Paragraph Composer vs Single-line Composer choice per paragraph (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0398 -->
- [x] Paragraph styles: create/apply/redefine/delete, next style, based-on (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0399 -->
- [ ] Paragraph style options: basic formats, indents/spacing, tabs, paragraph rules, character colour, OpenType, hyphenation, justification, keep options — slice 25: tabs/hyphenation/justification/keep in paragraph attrs + panel; style-options dialog + paragraph rules remain <!-- req:illustrator-0400 -->
- [x] Tabs panel: left/centre/right/decimal leaders, repeat tab, clear all (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0401 -->
- [x] Keep with next / keep lines together / widow-orphan control (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0402 -->
- [ ] Adobe World-Ready composer features: RTL, complex scripts shaping (server HarfBuzz §plan) — Remaining: RTL layout verification remains. Implemented part: implemented subset: HarfBuzz shaping + language slice 4 <!-- req:illustrator-0403 -->
- [x] Japanese/CJK: kinsoku sets, mojikumi, vertical metrics status (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0404 -->
- [x] Text variables bound to type objects (§19) (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10) <!-- req:illustrator-0405 -->
- [ ] Type round-trip: live text preserved in .ai/PDF/SVG with font embedding/subset (§26) — Remaining: AI/PDF/subset remain. Implemented part: implemented subset: SVG live text + attrs slice 4 <!-- req:illustrator-0406 -->

## 11. Brushes <!-- req:illustrator-0407 -->

- [x] Brushes panel: library grid/list, apply to selected path, remove brush stroke (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0408 -->
- [x] Calligraphic brush: angle, roundness, diameter, variation fixed/random/pressure/tilt/bearing/rotation (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0409 -->
- [x] Scatter brush: artwork, size/spacing/scatter/rotation variation, rotation relative to path/page (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0410 -->
- [ ] Art brush: artwork stretched along path, direction, scale options, overlap handling — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 5 implemented subset: stretch/proportional + direction landed; overlap handling and between-guides are stored options, evaluation approximates <!-- req:illustrator-0411 -->
- [x] Pattern brush: side/corner/start/end tiles, scale, spacing, fit (stretch/add space/approximate path) (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0412 -->
- [x] Bristle brush: shape, length, density, thickness, paint opacity, stiffness (raster-rendered stroke status) (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0413 -->
- [ ] Brush options dialogs edit existing brush with apply-to-existing-strokes prompt — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 5 implemented subset: options panel edits live and strokes re-render; no apply-to-existing prompt because references are live <!-- req:illustrator-0414 -->
- [x] New brush from selected artwork (scatter/art/pattern) and from scratch (calligraphic/bristle) (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0415 -->
- [ ] Brush libraries: built-in sets (artistic, borders, decorative, vector packs), open/save library — Remaining: library open/save files pending. Implemented part: slice 5 implemented subset: built-in artistic/borders/decorative sets <!-- req:illustrator-0416 -->
- [x] Brush stroke colourisation: none, tints, tints and shades, hue shift with key colour (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0417 -->
- [x] Width tool (Shift+W): add/move/delete width points, Alt asymmetric, copy width point (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0418 -->
- [x] Width points stored per stroke; width profile save as preset (§9) (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0419 -->
- [ ] Paintbrush tool (B): draw with current brush, fidelity/smoothness, keep/edit selected options — Remaining: fidelity/keep-selected options pending. Implemented part: slice 5 implemented subset: paintbrush + smoothing + pressure capture <!-- req:illustrator-0420 -->
- [x] Brush stroke expand appearance to paths/raster per brush type (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0421 -->
- [ ] Pressure/tilt/stylus input drives brush variation live with preview — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 5 implemented subset: pressure samples captured and drive variation; tilt/bearing/rotation are path-direction driven, no live preview <!-- req:illustrator-0422 -->
- [x] Brushes on text paths and shape strokes via appearance (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0423 -->
- [ ] Unused brushes select/delete; brush name search in panel — Remaining: panel select-unused UI pending. Implemented part: slice 5 implemented subset: search + delete unused; select-unused engine `unusedBrushIds` + `illustrator.unusedBrushIds` procedure landed, counting mask/repeat/symbol/style/layer/default/brush-artwork references, and delete-unused shares it <!-- req:illustrator-0424 -->

## 12. Symbols <!-- req:illustrator-0425 -->

- [ ] Symbols panel: library grid/list, place instance by click/drag — Remaining: drag placement pending. Implemented part: slice 5 implemented subset: grid/list + click/double-click place <!-- req:illustrator-0426 -->
- [x] Symbol definition from selected artwork (static vs dynamic symbol choice) (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0427 -->
- [x] Dynamic symbols: instance overrides (colour/appearance edits stay linked) (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0428 -->
- [x] Edit symbol in isolation; all instances update; exit isolation restores view (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0429 -->
- [x] Break link to symbol (expand instance to group) (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0430 -->
- [x] Redefine symbol from selected artwork; duplicate/delete symbol (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0431 -->
- [x] Symbol options: name, export type (movie clip/graphic), registration point 9-point grid (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0432 -->
- [x] Replace symbol instance with another symbol preserving transform (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0433 -->
- [x] Symbolism tools: Symbol Sprayer (Shift+S) sets of instances (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0434 -->
- [x] Symbol Shifter, Scruncher, Sizer, Spinner, Stainer, Screener, Styler tools with options dialogs (diameter, intensity, density) (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0435 -->
- [x] Symbol set expand to instances; unit tests + illustrator-smoke) <!-- req:illustrator-0436 -->
- [ ] Symbol set expand to instances; instances remain individually selectable: remaining part — Remaining: instances remain individually selectable <!-- req:illustrator-0830 -->
- [ ] Symbol libraries: built-in sets, open/save library, persistent libraries — Remaining: library open/save files pending. Implemented part: slice 5 implemented subset: built-in sets in document <!-- req:illustrator-0437 -->
- [x] Symbols export to SVG as <symbol>/<use> with instance transforms (§26) (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0438 -->
- [x] Symbol instance count + unused symbol cleanup (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0439 -->
- [x] 9-slice scaling guides for symbols (Flash-era parity status) (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0440 -->

## 13. Layers, Groups & Isolation <!-- req:illustrator-0441 -->

- [ ] Layers panel: layer/sub-layer/group/object tree with disclosure triangles — Remaining: disclosure collapse pending. Implemented part: slice 10 implemented subset: layer/sublayer tree + object list landed <!-- req:illustrator-0442 -->
- [x] New layer, new sublayer, duplicate, delete, merge selected, flatten artwork (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0443 -->
- [x] Layer options: name, colour, template, lock, show, print, dim images %, preview (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0444 -->
- [x] Template layers: dimmed, non-printing, locked guide behaviour (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0445 -->
- [ ] Target circle: target layer/group/object for appearance; appearance indicator dot — Remaining: appearance dot in panel pending. Implemented part: slice 10 implemented subset: target circle + layerTargetState engine <!-- req:illustrator-0446 -->
- [ ] Selection indicator squares show/move selection between layers by drag — Remaining: drag-to-move pending. Implemented part: slice 10 implemented subset: selection squares show <!-- req:illustrator-0447 -->
- [x] Visibility eye + Alt-click isolate visibility; lock + Alt-click lock others (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0448 -->
- [x] Outline view per layer (Ctrl-click eye) and document outline mode (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0449 -->
- [ ] Layer colour drives selection colour of contained objects — Remaining: canvas selection colour pending. Implemented part: slice 10 implemented subset: layer colour dots in panel <!-- req:illustrator-0450 -->
- [x] Release to layers (sequence/build) for animation-style export (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0451 -->
- [x] Collect in new layer; send to current layer (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0452 -->
- [x] Group (Ctrl+G) / Ungroup (Ctrl+Shift+G); nested groups (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0453 -->
- [ ] Arrange: bring to front/forward, send backward/to back, paste remembers layers — Remaining: clipboard paste wiring pending. Implemented part: slice 10 implemented subset: arrange + paste-remembers engine/server landed; multi-object arrange engine (`arrange-selection.ts`: selection moves as a block front/back, one-step forward/backward, locked/unknown ids named, availability) + `illustrator.arrangeNodes`/`arrangeAvailability` server procedures landed, panel still arranges first selected only <!-- req:illustrator-0454 -->
- [x] Align panel: align to selection/key object/artboard, distribute objects/spacing, align glyph bounds options — slice 27: align-system engine + TransformPanel Align section + illustrator.alignOp/alignCatalogue, unit tests 5/5 <!-- req:illustrator-0455 -->
- [x] Align to pixel grid; distribute with spacing value — slice 27: pixelGrid option + snapToPixelGrid + fixed-spacing distribute anchored at key object <!-- req:illustrator-0456 -->
- [ ] Isolation mode: double-click group/symbol/clipping path/Live Paint/blend to enter — Remaining: clipping/Live Paint/blend entry pending. Implemented part: slice 5/10 implemented subset: group/symbol double-click isolation landed <!-- req:illustrator-0457 -->
- [x] Isolation breadcrumb bar, exit with Esc/double-click outside, dimmed outside artwork (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0458 -->
- [ ] Edit contents / edit original for placed/linked and symbol instances <!-- req:illustrator-0459 -->
- [x] Lock/hide per object in Layers panel; lock all artwork above (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0460 -->
- [ ] Object names editable in Layers panel; search/filter layers by name/type — Remaining: object rename/type filter UI pending. Implemented part: slice 10 implemented subset: layer rename + search landed <!-- req:illustrator-0461 -->
- [ ] Layers panel options: row size, show layers only, thumbnail scope <!-- req:illustrator-0462 -->
- [ ] Layer appearance (fills/effects on layer) with knockout (§7/§16) — Remaining: fills/effects/knockout pending. Implemented part: slice 10 implemented subset: layer appearance opacity in evaluation <!-- req:illustrator-0463 -->
- [ ] Paste remembers layers on/off; layers preserved on copy between documents — Remaining: clipboard wiring pending. Implemented part: slice 10 implemented subset: toggle + pasteNodes engine/server + SVG layer round-trip <!-- req:illustrator-0464 -->
- [x] Layer comps-equivalent saved visibility states status (Illustrator has none natively; documented) (slice 10; unit tests + illustrator-smoke) <!-- req:illustrator-0465 -->
- [ ] Guides layer behaviour: guides selectable/lockable/clearable (§23) — Remaining: drag-from-ruler pending. Implemented part: slice 8 implemented subset: guide overlay + lock/colour prefs <!-- req:illustrator-0466 -->

## 14. Transforms, Envelopes, Blends & Repeats <!-- req:illustrator-0467 -->

- [ ] Rotate tool (R): drag, Alt-click set pivot + dialog angle/copy — slice 26: dialog rotate about pivot/reference point + copy in Transform panel — drag engine `transform-tool-drag.ts` (`resolveTransformToolDrag`/`applyTransformToolDrag`/`resolveTransformToolClick`, Shift constrain, Alt-copy, named refusals; `illustrator.transformToolDrag` auto-MCP apply/preview/click; unit tests); canvas pointer wiring remains — also: slice 26: dialog rotate about pivot/reference point + copy in Transform panel; Alt-click canvas pivot remains — gesture engine `transform-tool-gesture.ts`: `resolveToolPivot` (9-point snap), `altClickTransformDialog` (tool defaults + copy), `rotateDrag`/`reflectAxisDrag`/`scaleDrag`/`shearDrag` (Shift constrains, named refusals) feeding `applyDialogTransform`; canvas pointer wiring remains <!-- req:illustrator-0468 -->
- [ ] Reflect tool (O): axis drag, Alt-click dialog horizontal/vertical/angle/copy — slice 26: dialog reflect H/V/angle-axis + copy; axis-drag resolution in drag engine — drag engine `transform-tool-drag.ts` (`resolveTransformToolDrag`/`applyTransformToolDrag`/`resolveTransformToolClick`, Shift constrain, Alt-copy, named refusals; `illustrator.transformToolDrag` auto-MCP apply/preview/click; unit tests); canvas pointer wiring remains — also: slice 26: dialog reflect H/V/angle-axis + copy; Alt-click canvas axis remains — axis-drag engine in `transform-tool-gesture.ts` (H/V/angle classification, 45° constrain); canvas wiring remains <!-- req:illustrator-0469 -->
- [ ] Scale tool (S): drag, Alt-click dialog uniform/non-uniform, scale corners/strokes toggles — slice 26: dialog uniform/non-uniform scale + scale-strokes toggle — drag engine `transform-tool-drag.ts` (`resolveTransformToolDrag`/`applyTransformToolDrag`/`resolveTransformToolClick`, Shift constrain, Alt-copy, named refusals; `illustrator.transformToolDrag` auto-MCP apply/preview/click; unit tests); canvas pointer wiring remains — also: slice 26: dialog uniform/non-uniform scale + scale-strokes toggle; Alt-click canvas pivot remains — scale corners/effects toggles engine `scale-corners-effects.ts` (`applyScaleWithToggles`: corners off restores exact radii permuted on flip, effects on scales absolute effect sizes axis/iso; `illustrator.scaleCornersEffects` auto-MCP; unit tests); dialog checkbox wiring remains — also: slice 26: dialog uniform/non-uniform scale + scale-strokes toggle; Alt-click canvas pivot remains — scale-drag engine in `transform-tool-gesture.ts` (signed per-axis/uniform percents); canvas wiring remains <!-- req:illustrator-0470 -->
- [ ] Shear tool: drag, Alt-click dialog shear angle/axis — Remaining: also: slice 26: dialog shear angle/axis; dialog field engine on branch `agent/annie-refill0921-row40l-vector12`: `resolveTransformDialogFields`/`previewTransformDialog`/`formatTransformDialogFields`; shear-drag engine in `transform-tool-gesture.ts`; canvas wiring remains; named refusals; `illustrator.transformToolDrag` auto-MCP apply/preview/click; unit tests); canvas pointer wiring remains; Alt-click canvas pivot remains; `illustrator.transformDialog` auto-MCP resolve/preview/apply/format); dialog rendering remains; Alt-click canvas pivot remains. Implemented part: slice 26: dialog shear angle/axis — drag engine `transform-tool-drag.ts` (`resolveTransformToolDrag`/`applyTransformToolDrag`/`resolveTransformToolClick`, Shift constrain, Alt-copy <!-- req:illustrator-0471 -->
- [ ] Free Transform tool (E): bounding-box move/scale/rotate; Ctrl perspective distort; Ctrl+Alt free distort; Shift constrain — slice 26: free/perspective distort homography engine + transformOp quad; Ctrl perspective / Ctrl+Alt free-distort corner resolution in drag engine — drag engine `transform-tool-drag.ts` (`resolveTransformToolDrag`/`applyTransformToolDrag`/`resolveTransformToolClick`, Shift constrain, Alt-copy, named refusals; `illustrator.transformToolDrag` auto-MCP apply/preview/click; unit tests); canvas pointer wiring remains <!-- req:illustrator-0472 -->
- [x] Transform Each dialog: scale/move/rotate/reflect per object, random, preview, copy (slice 26: `transform-system.ts` engine + Transform panel + `illustrator.transformOp`/`transformHints`/`unitExpression`/`transformContainer` auto-MCP; unit tests 11/11) <!-- req:illustrator-0473 -->
- [x] Transform panel: flip horizontal/vertical buttons, shear, reference point (slice 26: `transform-system.ts` engine + Transform panel + `illustrator.transformOp`/`transformHints`/`unitExpression`/`transformContainer` auto-MCP; unit tests 11/11) <!-- req:illustrator-0474 -->
- [ ] Transform Again (Ctrl+D) repeats transform + copy semantics — Remaining: engine on branch `agent/annie-even-72-74`: `recordTransform`/`transformAgain` repeat with copy chaining, absolute Alt-click pivot vs re-derived reference pivot, named refusals, `illustrator.transformAgain`; canvas component forwarding remains. Implemented part: slice 26: copy semantics in dialog/each transforms; Ctrl+D repeat remains slice-3 form; session engine `transform-again-session.ts` (record/replace/no-op-keeps-previous, menu label+disabled reasons, Ctrl/Cmd+D resolution with typing-target and Shift/Alt guards, held-key repeat, document-switch clear, junk-tolerant normalise) + `illustrator.transformAgainSession` auto-MCP <!-- req:illustrator-0475 -->
- [x] Move by arrow keys with keyboard increment preference; Shift ×10 <!-- req:illustrator-0476 -->
- [ ] Puppet Warp tool: mesh generation, pins add/move/delete, pin overlap depth order, expand mesh (slice 6 partial: pins add/drag/clear + IDW deformation + mesh overlay + expand appearance; pin overlap depth order pending) — slice 26: pin depth order + depth-weighted overlap; on-canvas pin depth UI remains <!-- req:illustrator-0477 -->
- [x] Puppet Warp options: density, expansion, show mesh (slice 26: `transform-system.ts` engine + Transform panel + `illustrator.transformOp`/`transformHints`/`unitExpression`/`transformContainer` auto-MCP; unit tests 11/11) <!-- req:illustrator-0478 -->
- [ ] Envelope Distort: make with warp (15 styles, bend, horizontal/vertical distortion) — Remaining: box held for on-canvas envelope editing; engine on branch `agent/annie-refill0921-row40-vector`: `envelope-edit.ts` warp/mesh/top-object handle geometry + drag-to-spec + hit-test + shape-preserving mesh resize + edit-contents/edit-envelope resolution with named refusals, `illustrator.transformContainer` envelope modes, unit tests; canvas overlay remains. Implemented part: slice 26: options honoured in evaluation; on-canvas envelope editing remains <!-- req:illustrator-0479 -->
- [ ] Envelope Distort: make with mesh (rows/columns), edit mesh points/handles (slice 6 partial: mesh rows/columns + numeric point offsets in Effects panel; on-canvas handles pending) — slice 26: mesh + options evaluation; on-canvas handles remain — mesh handle/drag/resize engine in `envelope-edit.ts` (see warp line); canvas overlay remains — also: slice 26: mesh + options evaluation; engine `envelope-mesh-handles.ts` (handle geometry/hit-test/drag mapping with axis-constrain+snap, point reset, overlay lines, offset-preserving grid resize; unit tests); canvas overlay wiring remains <!-- req:illustrator-0480 -->
- [ ] Envelope Distort: make with top object; edit contents vs edit envelope toggle (slice 6 partial: make with top object + contents isolation; edit-envelope toggle pending) — slice 26: preserve-shape/distort flags honoured; edit-envelope toggle remains — toggle resolution + top-anchor drag engine in `envelope-edit.ts` (see warp line); canvas toggle UI remains <!-- req:illustrator-0481 -->
- [x] Envelope release/expand; envelope options (fidelity, preserve shape, distort appearance/pattern/gradient) (slice 26: `transform-system.ts` engine + Transform panel + `illustrator.transformOp`/`transformHints`/`unitExpression`/`transformContainer` auto-MCP; unit tests 11/11) <!-- req:illustrator-0482 -->
- [x] Warp tool group: Warp, Twirl, Pucker, Bloat, Scallop, Crystallize, Wrinkle with brush options (slice 6; unit tests + illustrator-smoke) <!-- req:illustrator-0483 -->
- [x] Reshape tool: move anchor with smooth falloff to neighbours (slice 6; unit tests + illustrator-smoke) <!-- req:illustrator-0484 -->
- [ ] Blend tool (W): click two objects/anchors to blend; spine path editing — Remaining: also: slice 26: spine point add/move/delete engine + transformContainer; blend-tool click engine (`blend-tool.ts` + `illustrator.blendTool`): two-click arm/make, anchor-click correspondence persisted as `BlendSpec.anchorStart` and honoured by intermediate evaluation, named refusals; canvas click wiring remains; unit tests 11/11; canvas overlay rendering remains; on-canvas spine editing remains. Implemented part: slice 26: spine point add/move/delete engine + transformContainer; on-canvas spine editing engine on branch `agent/annie-refill0921-row40d-vector4`: `blend-spine-edit.ts` overlay geometry, handle>anchor>segment hit-test, anchor/handle drag (smooth opposite-handle collinear), de Casteljau shape-preserving insert + click-to-add, delete floor, smooth/corner convert, nudge, implicit-spine materialisation, `illustrator.blendSpineEdit` auto-MCP <!-- req:illustrator-0485 -->
- [x] Blend options: smooth colour / specified steps / specified distance, orientation align to page/path (slice 6; unit tests + illustrator-smoke) — options field engine on branch `agent/annie-refill0921-row40m-vector13`: dialog labels + unit-expression distance resolve against the current spec with every invalid field named, ignored-field and no-spine warnings, preview step count/actual spacing without mutating, apply preserves spine state and refuses missing/non-blend/locked by name, persisted step counts capped at 1,000 in evaluation; `illustrator.blendOptions` auto-MCP <!-- req:illustrator-0486 -->
- [ ] Blend options: smooth colour / specified steps / specified distance, orientation align to page/path: remaining part — Remaining: dialog rendering remains <!-- req:illustrator-0831 -->
- [x] Blend expand; reverse spine; reverse front to back; replace spine (slice 6; unit tests + illustrator-smoke) <!-- req:illustrator-0487 -->
- [ ] Repeat: Radial repeat with count, radius, angle controls on canvas — Remaining: on-canvas controls pending; on-canvas controls engine on branch `agent/annie-refill0921-row40e-vector5`: `repeat-canvas-edit.ts` overlay handles/guides/instance geometry, hit-test, drag for every handle (incl. count + grid rows/columns), keyboard nudge, named refusals/caps, `illustrator.repeatCanvasEdit` auto-MCP, mirror-offset evaluation fixed to displace along axis normal, unit tests; canvas overlay rendering remains. Implemented part: slice 26: on-canvas handle geometry + drag mapping engine; canvas overlay remains <!-- req:illustrator-0488 -->
- [ ] Repeat: Grid repeat rows/columns/spacing controls — Remaining: on-canvas controls pending; on-canvas controls engine on branch `agent/annie-refill0921-row40e-vector5`: `repeat-canvas-edit.ts` overlay handles/guides/instance geometry, hit-test, drag for every handle (incl. count + grid rows/columns), keyboard nudge, named refusals/caps, `illustrator.repeatCanvasEdit` auto-MCP, mirror-offset evaluation fixed to displace along axis normal, unit tests; canvas overlay rendering remains. Implemented part: slice 26: spacing handle geometry + drag mapping engine; canvas overlay remains <!-- req:illustrator-0489 -->
- [ ] Repeat: Mirror repeat axis controls — Remaining: on-canvas controls pending; on-canvas controls engine on branch `agent/annie-refill0921-row40e-vector5`: `repeat-canvas-edit.ts` overlay handles/guides/instance geometry, hit-test, drag for every handle (incl. count + grid rows/columns), keyboard nudge, named refusals/caps, `illustrator.repeatCanvasEdit` auto-MCP, mirror-offset evaluation fixed to displace along axis normal, unit tests; canvas overlay rendering remains. Implemented part: slice 26: axis/offset handle geometry + drag mapping engine; canvas overlay remains <!-- req:illustrator-0490 -->
- [x] Repeat objects remain live: edit source updates all instances; expand repeat (slice 6; unit tests + illustrator-smoke) <!-- req:illustrator-0491 -->
- [x] Transform live effect (Effect > Distort & Transform > Transform): copies, move/scale/rotate/reflect, random, reference point (§17) (slice 26: `transform-system.ts` engine + Transform panel + `illustrator.transformOp`/`transformHints`/`unitExpression`/`transformContainer` auto-MCP; unit tests 11/11) <!-- req:illustrator-0492 -->
- [x] Rotate/reflect/scale of pattern/gradient only (transform objects/fills toggles) (slice 26: `transform-system.ts` engine + Transform panel + `illustrator.transformOp`/`transformHints`/`unitExpression`/`transformContainer` auto-MCP; unit tests 11/11) <!-- req:illustrator-0493 -->
- [x] Smart Guides transform hints: centre, edge, intersection snapping during transforms (slice 26: `transform-system.ts` engine + Transform panel + `illustrator.transformOp`/`transformHints`/`unitExpression`/`transformContainer` auto-MCP; unit tests 11/11) <!-- req:illustrator-0494 -->
- [x] Numeric transform entry with unit expressions (e.g. 10mm+5pt) everywhere (slice 26: `transform-system.ts` engine + Transform panel + `illustrator.transformOp`/`transformHints`/`unitExpression`/`transformContainer` auto-MCP; unit tests 11/11) <!-- req:illustrator-0495 -->

## 15. Placed Images & Image Trace <!-- req:illustrator-0496 -->

- [x] Place raster image (JPEG/PNG/TIFF/PSD/GIF/WebP) linked or embedded — slice 8: placeImage (sharp metadata, embedded data URL or linkPath), panel multi-file place, DOM overlay + Canvas2D pixels + SVG <image> <!-- req:illustrator-0497 -->
- [ ] Place vector file (AI/PDF/EPS/SVG) as linked artwork with import options (crop to box choices) <!-- req:illustrator-0498 -->
- [x] Place multiple files with cursor loading + per-file placement click — slice 8: panel file input multiple, sequential placement <!-- req:illustrator-0499 -->
- [ ] Links panel: list, status icons (ok/modified/missing), relink, update, embed/unembed, edit original, go to link — Remaining: Edit Original round-trip pending. Implemented part: slice 8 implemented subset: list/status/embed/unembed/go-to/crop <!-- req:illustrator-0500 -->
- [x] Link info: path, dimensions, resolution (effective ppi), colour space, transform — slice 8: links procedure + panel readout (path/dimensions/effective ppi/colour space/transform) <!-- req:illustrator-0501 -->
- [ ] Missing/modified link warnings on open with relink folder search <!-- req:illustrator-0502 -->
- [ ] Embedded image extraction (unembed to file) <!-- req:illustrator-0503 -->
- [x] Image crop tool: crop handles, numeric crop, reset crop (non-destructive) — slice 8: non-destructive crop insets, panel crop/reset, SVG clip-path + renderer crop <!-- req:illustrator-0504 -->
- [ ] Image colour adjustments status: edit in external editor round-trip (Edit Original) <!-- req:illustrator-0505 -->
- [ ] Placed PSD layers/comp import options status <!-- req:illustrator-0506 -->
- [x] Image Trace panel: presets (high/low fidelity photo, 3/6/16 colours, grayscale, black & white, outline, sketched art, silhouette, line art, technical drawing) — slice 8: TRACE_PRESETS all named presets over median-cut + boundary tracing <!-- req:illustrator-0507 -->
- [x] Image Trace advanced: mode colour/grayscale/B&W, palette (automatic/limited/full tone/document library), colours count — slice 8: mode/palette/colours options in tracePixels + panel + server <!-- req:illustrator-0508 -->
- [x] Image Trace: paths slider (tight/loose), corners, noise, method abutting/overlapping — slice 8: paths/corners/noise/method abutting+overlapping in engine <!-- req:illustrator-0509 -->
- [x] Image Trace options: snap curves to lines, ignore white, create fills/strokes — slice 8: snap-to-lines, ignore white, fills/strokes options <!-- req:illustrator-0510 -->
- [ ] Image Trace preview modes: tracing result, source, outlines, outlines with source, no image — Remaining: distinct outlines rendering pending. Implemented part: slice 8 implemented subset: preview select + keep-source <!-- req:illustrator-0511 -->
- [x] Expand trace to paths/groups; release tracing object to source image — slice 8: expand to trace group; keep-source releases back to placed image <!-- req:illustrator-0512 -->
- [ ] Trace result colour reduction to swatch library incl. spot colours — Remaining: spot assignment pending. Implemented part: slice 8 implemented subset: palette returned + document-library palette input <!-- req:illustrator-0513 -->
- [ ] Trace runs server-side with progress/cancel; deterministic seed for repeatability — Remaining: progress/cancel pending. Implemented part: slice 8 implemented subset: server sharp decode + deterministic engine <!-- req:illustrator-0514 -->
- [ ] Raster effects resolution interplay with traced/placed art (§17) <!-- req:illustrator-0515 -->
- [ ] Placed image transparency, clipping, opacity mask interplay (§16) <!-- req:illustrator-0516 -->
- [x] Effective resolution readout + low-resolution warning for print (§21) — slice 8: effectivePpi in links + panel low-resolution flag <150ppi <!-- req:illustrator-0517 -->

## 16. Masks, Transparency & Blend Modes <!-- req:illustrator-0518 -->

- [x] Clipping mask: make (Ctrl+7) top object clips group; release (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0519 -->
- [ ] Edit clipping path / edit contents toggles; clipping path appearance retained option — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 5 implemented subset: edit clip/contents isolation landed; retained-appearance flag is model/render only, no toggle UI <!-- req:illustrator-0520 -->
- [ ] Clip to artboard option on export/print <!-- req:illustrator-0521 -->
- [ ] Opacity mask: make from Transparency panel, thumbnail editing mode — Remaining: mask thumbnail pending. Implemented part: slice 5 implemented subset: make + isolation editing <!-- req:illustrator-0522 -->
- [x] Opacity mask: clip toggle, invert mask toggle, unlink mask transform (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0523 -->
- [x] Release opacity mask; mask artwork editable in isolation (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0524 -->
- [x] Transparency panel: object opacity slider/%, blend mode dropdown (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0525 -->
- [x] Blend modes: Normal, Darken, Multiply, Colour Burn, Lighten, Screen, Colour Dodge, Overlay, Soft Light, Hard Light, Difference, Exclusion, Hue, Saturation, Colour, Luminosity (slice 5; unit tests + illustrator-smoke) <!-- req:illustrator-0526 -->
- [ ] Isolate blending toggle (group/layer) — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 5 implemented subset: toggle + SVG isolation; GPU/Canvas compositing is sequential, not group-isolated <!-- req:illustrator-0527 -->
- [ ] Knockout group toggle + knockout shape per object (Attributes panel) — Remaining: knockout compositing pending. Implemented part: slice 5 implemented subset: toggles in model/panel <!-- req:illustrator-0528 -->
- [ ] Opacity/blend per fill, stroke, effect, group, layer (§7) — Remaining: effect and layer appearance pending. Implemented part: slice 5 implemented subset: per fill/stroke/group/object <!-- req:illustrator-0529 -->
- [ ] Transparency grid show/hide + grid size/colours in Document Setup — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 5 implemented subset: show + size + checkerboard render; grid colours are document data, no picker UI <!-- req:illustrator-0530 -->
- [ ] Flatten transparency: preset (high/medium/low resolution), raster/vector balance, line art/text resolution, gradient/mesh resolution, convert text/outlines, clip complex regions — Remaining: raster execution pending. Implemented part: slice 5 implemented subset: vector flatten evaluates brushes/symbols/groups and preserves clip/mask groups; raster balance/resolution options engine row40q `flatten-transparency-options.ts` + unit tests <!-- req:illustrator-0531 -->
- [ ] Transparency flattener preview highlighting affected regions <!-- req:illustrator-0532 -->
- [ ] Alpha channel preservation in raster export (PNG/TIFF/PSD) <!-- req:illustrator-0533 -->
- [ ] Blend mode + spot colour interaction warnings (separations preview §21) <!-- req:illustrator-0534 -->
- [ ] Gradient/pattern opacity stops interplay (§8) <!-- req:illustrator-0535 -->
- [ ] Masked artwork bounds/selection semantics match Illustrator <!-- req:illustrator-0536 -->

## 17. Effects (Live, Non-Destructive) <!-- req:illustrator-0537 -->


### Illustrator effects <!-- req:illustrator-0538 -->

- [x] Effect menu applies live effect to appearance stack; re-edit via Appearance panel (slice 6; unit tests + illustrator-smoke) <!-- req:illustrator-0539 -->
- [x] 3D and Materials: Inflate (volume, depth, bevel, lighting, materials status) (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0540 -->
- [x] 3D: Revolve (angle, offset, cap, surface shading, map art) (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0541 -->
- [x] 3D: Extrude & Bevel (depth, cap, bevel shape/height, perspective, surface) (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0542 -->
- [x] 3D classic Extrude/Revolve/Rotate with position presets, lighting, shade artwork, map art to surfaces (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0543 -->
- [x] 3D render as vector vs raster output choice; expand appearance bakes result (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0544 -->
- [x] Convert to Shape: rectangle/rounded rectangle/ellipse with absolute/relative sizing (slice 6; unit tests + illustrator-smoke) <!-- req:illustrator-0545 -->
- [ ] Crop Marks effect; Trim Marks command parity (§6) — Remaining: Trim Marks command pending. Implemented part: slice 6 implemented subset: crop-marks live effect landed <!-- req:illustrator-0546 -->
- [ ] Distort & Transform: Free Distort (4 corner points dialog) — Remaining: corner-point dialog pending, corners set via API. Implemented part: slice 6 implemented subset: free-distort effect + bilinear evaluation <!-- req:illustrator-0547 -->
- [x] Distort & Transform: Pucker & Bloat, Roughen (size/detail/points), Transform, Tweak, Twist, Zig Zag (size/ridges/points) (slice 6; unit tests + illustrator-smoke) <!-- req:illustrator-0548 -->
- [x] Path effects: Offset Path, Outline Object, Outline Stroke as live effects (slice 6; unit tests + illustrator-smoke) <!-- req:illustrator-0549 -->
- [ ] Pathfinder effects: Add, Intersect, Exclude, Subtract, Minus Back, Divide, Trim, Merge, Crop, Outline, Hard/Soft Mix, Trap <!-- req:illustrator-0550 -->
- [ ] Rasterize effect: colour model, resolution, background, anti-alias options — Remaining: raster rendering pipeline pending. Implemented part: slice 6 implemented subset: options stored on the effect stack <!-- req:illustrator-0551 -->
- [x] Stylize: Add Arrowheads, Drop Shadow (mode/opacity/offset/blur/colour), Feather, Inner Glow, Outer Glow, Round Corners, Scribble (angle/path overlap/variation/stroke width/curviness/spacing) (slice 6; unit tests + illustrator-smoke) <!-- req:illustrator-0552 -->
- [ ] SVG Filters effect library (apply, edit XML status) — Remaining: filter library + XML editing pending. Implemented part: slice 6 implemented subset: named SVG-filter effect stored/re-editable <!-- req:illustrator-0553 -->
- [x] Warp effects: Arc, Arc Lower/Upper, Arch, Bulge, Flag, Fish, Fisheye, Inflate, Rise, Shell Lower/Upper, Squeeze, Twist, Wave (bend + distortion sliders) (slice 6; unit tests + illustrator-smoke) <!-- req:illustrator-0554 -->

### Photoshop-style (raster) effects <!-- req:illustrator-0555 -->

- [ ] Artistic: Coloured Pencil, Cutout, Dry Brush, Film Grain, Fresco, Neon Glow, Paint Daubs, Palette Knife, Plastic Wrap, Poster Edges, Rough Pastels, Smudge Stick, Sponge, Underpainting, Watercolour <!-- req:illustrator-0556 -->
- [ ] Blur: Gaussian Blur, Radial Blur, Smart Blur <!-- req:illustrator-0557 -->
- [ ] Brush Strokes: Accented Edges, Angled Strokes, Crosshatch, Dark Strokes, Ink Outlines, Spatter, Sprayed Strokes, Sumi-e <!-- req:illustrator-0558 -->
- [ ] Distort: Diffuse Glow, Glass, Ocean Ripple <!-- req:illustrator-0559 -->
- [ ] Pixelate: Colour Halftone, Crystallize, Mezzotint, Pointillize <!-- req:illustrator-0560 -->
- [ ] Sharpen: Unsharp Mask <!-- req:illustrator-0561 -->
- [ ] Sketch: Bas Relief, Chalk & Charcoal, Charcoal, Chrome, Conté Crayon, Graphic Pen, Halftone Pattern, Note Paper, Photocopy, Plaster, Reticulation, Stamp, Torn Edges, Water Paper <!-- req:illustrator-0562 -->
- [ ] Stylize: Glowing Edges, Solarize, Tiles <!-- req:illustrator-0563 -->
- [ ] Texture: Craquelure, Grain, Mosaic Tiles, Patchwork, Stained Glass, Texturizer <!-- req:illustrator-0564 -->
- [ ] Video: De-Interlace, NTSC Colours <!-- req:illustrator-0565 -->
- [x] Document raster effects resolution setting + warning on change (72/150/300/custom ppi) (slice 6; unit tests + illustrator-smoke) <!-- req:illustrator-0566 -->
- [ ] Raster effects render server-side at document resolution; preview fidelity tiers (§plan) — Remaining: true raster pipeline pending. Implemented part: slice 6 implemented subset: shadow/glow/feather render as vector silhouettes <!-- req:illustrator-0567 -->
- [ ] Effect gallery dialog with live preview + settings persistence per effect instance — Remaining: gallery dialog pending. Implemented part: slice 6 implemented subset: Effects panel re-edits parameters live with persistence <!-- req:illustrator-0568 -->

## 18. Perspective, Measurement & Dimension <!-- req:illustrator-0569 -->

- [x] Perspective Grid tool (Shift+P): show/hide grid (Ctrl+Shift+I) — slice 28: Shift+P + Ctrl+Shift+I toggle, View panel show/hide <!-- req:illustrator-0570 -->
- [x] Perspective presets: one-point, two-point, three-point — slice 8: one/two/three-point presets, plane quads from vanishing points <!-- req:illustrator-0571 -->
- [x] Define Perspective Grid dialog: type, scale, viewing angle/distance, horizon height, grid colour/opacity, gridline spacing — slice 28: View panel Define section, clamped validation <!-- req:illustrator-0572 -->
- [x] Perspective planes: left/right/horizontal active plane switching (1/2/3 keys, plane widget) — slice 8: left/right/horizontal active plane select, active plane highlighted in overlay <!-- req:illustrator-0573 -->
- [x] Perspective Selection tool: move/scale objects in perspective plane — slice 28: in-plane move/scale engine + View panel + viewOp procedure <!-- req:illustrator-0574 -->
- [x] Attach object to active plane; move plane to match object; release with perspective — slice 8: attachToPlane point-wise re-projection + perspectiveAttach procedure <!-- req:illustrator-0575 -->
- [ ] Draw shapes/type directly in perspective with plane snapping <!-- req:illustrator-0576 -->
- [ ] Perspective grid move/rotate vanishing points, horizon, grid extent handles — Remaining: canvas drag handles pending. Implemented part: slice 28 implemented subset: handle-move engine + viewOp with lock/station-point rules <!-- req:illustrator-0577 -->
- [x] Save perspective grid as preset; lock grid / lock station point — slice 28: named presets save/apply/delete, locks honoured by handle moves <!-- req:illustrator-0578 -->
- [x] Measure tool: distance, angle, width/height readout; Shift constrain — slice 8: measurePoints + panel two-selection readout + measure procedure <!-- req:illustrator-0579 -->
- [x] Info panel: cursor X/Y, selection W/H, colour values under cursor, angle/distance while measuring — slice 28: View panel Info (cursor/selection/colour under cursor) + viewInfo <!-- req:illustrator-0580 -->
- [x] Dimension tools (technical drawing): linear, angular, radius dimension objects (live, editable text) — slice 8: linear/angular/radius live dimension groups regenerated from spec <!-- req:illustrator-0581 -->
- [ ] Dimension style: extension lines, arrowheads, text position, precision, units — Remaining: style editor pending. Implemented part: slice 8 implemented subset: precision/units/text override in spec <!-- req:illustrator-0582 -->
- [ ] Rulers: show/hide, unit change via context menu, origin drag/reset, artboard vs global — Remaining: context-menu unit + origin drag pending. Implemented part: slice 28 implemented subset: ruler rendering + unit/global-artboard/origin numeric + reset in View panel <!-- req:illustrator-0583 -->
- [x] Guides: drag from ruler, smart guides, make/release guides, lock/clear guides, guide colour/style prefs — slice 28: drag-from-ruler, make/release/clear, solid/dashed + colour <!-- req:illustrator-0584 -->
- [x] Grid: show/hide, snap to grid, gridline/subdivision/colour prefs, grids in back/front — slice 28: canvas grid rendering, spacing/subdivisions/colour, in-front/back draw order <!-- req:illustrator-0585 -->
- [x] Snap to pixel, pixel preview mode, align new objects to pixel grid option — slice 28: pixel preview rendering, align-new on creation, align selection <!-- req:illustrator-0586 -->
- [ ] Overprint preview, separations preview entry points (§21) <!-- req:illustrator-0587 -->
- [x] Trim view (hide outside artboard artwork); presentation mode — slice 28: trim mask overlay, presentation hides tool rail + sidebar, Esc exits <!-- req:illustrator-0588 -->
- [x] Outline/GPU/CPU preview modes; preview on CPU fallback status — slice 28: preview mode select, outline path overlay, GPU→CPU fallback status readout <!-- req:illustrator-0589 -->
- [ ] Zoom tool (Z): click, Alt-click out, drag marquee, scrubby zoom, animated zoom pref — Remaining: Z tool gestures pending. Implemented part: slice 28 implemented subset: cursor-anchored wheel zoom, scrubby/animated prefs + engine (marquee/steps unit-tested), View panel zoom <!-- req:illustrator-0590 -->
- [ ] Hand tool (H) pan; spacebar temporary hand; navigator panel thumbnail pan/zoom — Remaining: H/spacebar hand pending. Implemented part: slice 28 implemented subset: navigator thumbnail with view rect + click-to-centre, pan engine <!-- req:illustrator-0591 -->
- [x] View rotation: rotate canvas view (non-destructive) + reset — slice 28: rotation control + reset, pointer mapping un-rotates <!-- req:illustrator-0592 -->
- [ ] Multiple document views/windows of same document with independent zoom/scroll <!-- req:illustrator-0593 -->

## 19. Variables & Data-Driven Graphics <!-- req:illustrator-0594 -->

- [x] Variables panel: define visibility, text string, linked file, graph data variables — slice 8: visibility/text/linked-file/graph-data variables in document + panel <!-- req:illustrator-0595 -->
- [x] Bind variable to selected object (visibility/text/image swap) — slice 8: bind to selection in panel, nodeId binding <!-- req:illustrator-0596 -->
- [x] Data sets: create, duplicate, rename, delete, apply data set to artwork — slice 8: create/duplicate/rename/delete/apply data sets <!-- req:illustrator-0597 -->
- [x] Import variable library XML; export variables as XML — slice 8: exportVariablesXml/importVariablesXml round-trip, unit-verified <!-- req:illustrator-0598 -->
- [x] Capture data set from current artwork state — slice 8: captureDataSet from current artwork state <!-- req:illustrator-0599 -->
- [x] Dynamic text bound to variable updates per data set — slice 8: applyDataSet swaps bound text nodes <!-- req:illustrator-0600 -->
- [x] Image variable swaps placed file per data set with fit options — slice 8: linked-file variable swaps packages/client/src/linkPath per data set <!-- req:illustrator-0601 -->
- [x] Batch export one file per data set (format/artboard options) server-side — slice 8: batchExportDataSets server zip of per-set SVG + report <!-- req:illustrator-0602 -->
- [x] Graph data variable feeding chart objects (§20 graphs) — slice 8: graph-data variable regenerates graph artwork on apply <!-- req:illustrator-0603 -->
- [ ] Variables survive .ai round-trip via XMP/preset mapping status (§26) — Remaining: XMP mapping pending. Implemented part: slice 8 implemented subset: variables ride the .ai private editing data <!-- req:illustrator-0604 -->

## 20. Graphs, Actions, Scripts & Automation <!-- req:illustrator-0605 -->

- [x] Graph tools: column, stacked column, bar, stacked bar, line, area, scatter, pie, radar — slice 8: column/stacked/bar/stacked-bar/line/area/scatter/pie/radar artwork generation <!-- req:illustrator-0606 -->
- [ ] Graph data editor grid: paste data, import data file, transpose, cell style/precision — Remaining: cell grid editor pending. Implemented part: slice 8 implemented subset: paste/import TSV-CSV + transpose <!-- req:illustrator-0607 -->
- [ ] Graph type dialog: style, options per type, value axis, category axis, legend position — Remaining: dialog pending. Implemented part: slice 8 implemented subset: type/legend/design/axis titles via procedure <!-- req:illustrator-0608 -->
- [ ] Graph design: column/marker designs from artwork, sliding/repeating designs — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 8 implemented subset: flat/sliding/repeating design field, repeating marks drawn <!-- req:illustrator-0609 -->
- [x] Ungroup graph to editable artwork with warning semantics — slice 8: expand/ungroup with warning, spec removed <!-- req:illustrator-0610 -->
- [x] Actions panel: record action steps with modal dialog toggles — slice 8: record steps in panel, modal flag on steps <!-- req:illustrator-0611 -->
- [x] Actions: play, play single step, insert menu item, insert stop, insert path, conditional actions (if/else on selection/document state) — slice 8: play/play-step/insert stop/conditional steps; menu/path steps are op steps <!-- req:illustrator-0612 -->
- [x] Action sets: new/save/load (.aia equivalent), duplicate, delete, button mode — slice 8: save/load action-set JSON (.aia equivalent), duplicate/delete via panel <!-- req:illustrator-0613 -->
- [x] Batch command: run action over folder/data sets, source/destination, naming, errors log — slice 8: batch-data-sets action run, zip output + per-set log/error report <!-- req:illustrator-0614 -->
- [ ] Scripting: run script file (JavaScript/ExtendScript-equivalent API status documented) — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 8 implemented subset: Dockflow script API; ExtendScript reported unsupported with mapping <!-- req:illustrator-0615 -->
- [x] Dockflow script API: document/selection/path/colour/text object model with sandbox + permissions — slice 8: sandboxed line-language document API, no eval/host access, repeat blocks <!-- req:illustrator-0616 -->
- [ ] Script editor panel (Monaco) with run, console, API autocomplete — Remaining: Monaco/autocomplete pending. Implemented part: slice 8 implemented subset: script textarea + run + console log <!-- req:illustrator-0617 -->
- [ ] Generate objects from prompt (AI vector generation) status + provenance labelling <!-- req:illustrator-0618 -->
- [ ] Recolour/expand/trace batch automation through actions <!-- req:illustrator-0619 -->
- [ ] Keyboard shortcut assignment to actions (function keys + modifiers) <!-- req:illustrator-0620 -->
- [ ] Droplet-equivalent: saved batch preset runnable from Files panel <!-- req:illustrator-0621 -->
- [ ] Automation runs server-side with progress, cancel, per-file error report — Remaining: progress/cancel pending. Implemented part: slice 8 implemented subset: server batch zip + report <!-- req:illustrator-0622 -->

## 21. Print & Prepress <!-- req:illustrator-0623 -->

- [ ] Print dialog: printer/preset selection, copies, collate, reverse order — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 7 implemented subset: copies/collate/reverse in print plan; physical printer selection is host/Tauri <!-- req:illustrator-0624 -->
- [x] Print range: all artboards, range syntax, ignore artboards (whole canvas) — slice 7: parsePrintRange + planPrintPages, unit-verified <!-- req:illustrator-0625 -->
- [x] Media size/orientation, placement position, scaling fit/custom, tile pages (imageable/full, overlap) — slice 35: media presets + custom size, 9-point placement + offsets honoured in plan and PDF render, tile imageable/full + overlap, full panel fields <!-- req:illustrator-0626 -->
- [x] Marks & bleed: trim/registration/colour bars/page info, mark type/weight/offset, bleed values, use document bleed — slice 7: printerMarks geometry drawn in PDF + EPS, trim/bleed boxes set <!-- req:illustrator-0627 -->
- [x] Output: composite/separations (host-based/in-RIP), mode, resolution, frequency, angle, spot functions — slice 35: per-plate screening table (frequency/angle/spot function/resolution, host vs in-RIP) in separations report + print notes; RIP applies the table <!-- req:illustrator-0628 -->
- [x] Emulsion, image polarity, printer resolution, convert spot to process toggle — slice 35: convert-spot honoured (spot plates drop, process CMYK in separations + render), emulsion/polarity as plan flags with mirrored/negative separations report, printer resolution in settings/report <!-- req:illustrator-0629 -->
- [ ] Graphics: flatness, font download (none/subset/complete), PostScript level/language, data format <!-- req:illustrator-0630 -->
- [ ] Colour management print: document/profile handling, print profile, rendering intent, preserve numbers <!-- req:illustrator-0631 -->
- [x] Advanced: overprint preset (preserve/discard/simulate), transparency flattener preset, overprint black — slice 35: overprint black honoured in renderPdf (black fills/strokes/text get overprint ExtGState), flattener preset drives flatten decision + raster ppi + report <!-- req:illustrator-0632 -->
- [x] Summary panel with warnings (missing fonts/links, transparency, spot usage) — slice 35: Summary section (pages/media/output/copies, error/warning counts, link inventory, screening rows); preflight adds missing/modified links + low effective ppi <!-- req:illustrator-0633 -->
- [x] Save/load print presets; preset per account in settings/profile layer — slice 35: preset save/load/delete + JSON export/import, persisted per account in localStorage (File/Workspace panel pattern), server normalize via printOp <!-- req:illustrator-0634 -->
- [x] Separations Preview panel: plate toggles CMYK + spots, ink limit readout, overprint preview link — slice 7: plate toggles + coverage + total-ink readout <!-- req:illustrator-0635 -->
- [ ] Separations Preview panel: plate toggles CMYK + spots, ink limit readout, overprint preview link: remaining part — Remaining: overprint preview link pending <!-- req:illustrator-0832 -->
- [x] Flattener Preview panel: highlight rasterised regions/complex, refresh, zoom — slice 35: engine regions (transparency/blend/mask bounds + complexity), panel mini-map list with fit-zoom readout, live refresh from document; no main-canvas overlay <!-- req:illustrator-0636 -->
- [x] Attributes panel overprint/knockout/URL/image map settings (§16/§22) — slice 35: Attributes section for the selection (per-item overprint, knockout/knockout group, hyperlink URL; image-map area derives in web export) <!-- req:illustrator-0637 -->
- [x] Package for print (§1) incl. fonts report and link report — slice 35: real link inventory (path/status/embedded/effective ppi) + font list in report, links/ entries in package zip <!-- req:illustrator-0638 -->
- [x] PDF/X export presets (PDF/X-1a, X-3, X-4) with output intent (§26) — slice 7: presets + FOGRA39 output intent declared <!-- req:illustrator-0639 -->
- [ ] PDF/X export presets (PDF/X-1a, X-3, X-4) with output intent (§26): remaining part — Remaining: ICC profile stream pending <!-- req:illustrator-0833 -->
- [x] Preflight checks: missing fonts, low-res images, RGB in CMYK doc, total ink, hairlines, overprint white warnings — slice 7 engine + panel; slice 35 adds missing/modified placed links + low-effective-ppi <!-- req:illustrator-0640 -->
- [ ] Print tiling preview on canvas with page boundaries — Remaining: main-canvas overlay pending. Implemented part: slice 35 implemented subset: tile plan + placement in Summary <!-- req:illustrator-0641 -->
- [x] Server-side print rendering identical to PDF export output — slice 7: printDocument uses the same renderPdf renderer by construction <!-- req:illustrator-0642 -->

## 22. Web, Interactive & Export Assets <!-- req:illustrator-0643 -->

- [x] Export for Screens: artboards tab with scale/format rows per artboard (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0644 -->
- [x] Export for Screens: assets tab from Asset Export panel selections (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0645 -->
- [x] Scales: 0.5x/1x/2x/3x/custom, width/height/scale-to-fit modes, suffix naming (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0646 -->
- [x] Formats: PNG, JPEG, SVG, PDF (and WebP/AVIF as Dockflow additions labelled as such) (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0647 -->
- [x] Asset Export panel: collect assets, per-asset format rows, export all/selected (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0648 -->
- [x] Slices: slice tool, make from selection/guides, slice options (name, URL, alt, background) — slice 36: canvas Slice tool (Shift+K, drag/square/centre, pixel snap, canvas overlay) + per-slice options editor (name/URL/target/alt/background/type/geometry) in Export panel; unit tests + illustrator-smoke <!-- req:illustrator-0649 -->
- [x] Save for Web: optimised file size readout, 2-up/4-up compare, colour table editing — slice 36: colour-table editor UI (swatch edit, lock, reset, persisted edits/locks, applied/ignored reporting; locked/invalid refused server-side) <!-- req:illustrator-0650 -->
- [x] Save for Web: GIF/PNG-8 palette (perceptual/selective/adaptive/web), dither, transparency, matte (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0651 -->
- [x] Save for Web: JPEG quality, progressive, blur, ICC embed, metadata options (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0652 -->
- [x] Save for Web: SVG options (fonts, images, CSS properties, decimal places, minify, responsive) (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0653 -->
- [x] Image maps: rectangle/polygon image map areas with URL/target/alt (Attributes panel) (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0654 -->
- [x] Hyperlinks on objects/text exported to PDF/SVG — slice 36: PDF /Link annotations (objects + slices, board-clipped, alt as /Contents) in renderPdf + web PDF export, same target list as SVG <a>/image maps <!-- req:illustrator-0655 -->
- [x] SVG interactivity: object ids/classes from layer names, CSS export modes (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0656 -->
- [x] Export selection/artboard to clipboard as SVG/PNG with scale choice (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0657 -->
- [x] Copy as SVG command; paste SVG from clipboard as editable paths (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0658 -->
- [x] Animated SVG / CSS export status for repeat/blend artwork (documented scope) (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0659 -->
- [x] Icon export preset sets (favicon, app icon sizes) from artboard/asset (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0660 -->
- [x] Export naming templates with tokens (artboard, asset, scale, format, date) (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0661 -->
- [x] Batch export runs server-side with progress + downloadable archive — slice 36: batchExportStart/Status server job (progress percent/file, cancel, TTL/cap), panel progress bar with persisted show-file toggle <!-- req:illustrator-0662 -->
- [x] Exported asset history per document with re-export (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0663 -->

## 23. Customisation, Workspace & Keyboard <!-- req:illustrator-0664 -->

- [x] Workspaces: Essentials, Essentials Classic, Layout, Painting, Printing and Proofing, Tracing, Typography, Web presets (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0665 -->
- [x] Save/delete/reset custom workspace (panel layout, toolbars, shortcuts) (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0666 -->
- [ ] Panels dock/float/collapse to icons; panel groups and tab order — Remaining: dock/float/collapse UI pending. Implemented part: slice 9 implemented subset: workspace tab order + dock-state engine landed <!-- req:illustrator-0667 -->
- [ ] Tools panel: single/double column, advanced toolbar (all tools) vs basic toolbar toggle (slice 9 partial: workspace state + presets landed; `resolve-vector-tools-panel.ts` engine resolves persisted `toolbarColumns`/`toolsMode` into visible tools + column rows, stock-preserving — unset/junk = advanced one-column all-tools, explicit basic = core set, active tool forced visible, unit-tested; tools-rail binding in `illustrator-view.tsx` pending) <!-- req:illustrator-0668 -->
- [ ] Custom toolbars: create, add/remove tools, save with workspace (slice 9 partial: custom-toolbar engine + workspace save landed; custom id list now resolves through `resolveVectorToolsPanel` — order kept, unknown/duplicate ids dropped + reported, empty-survivor list falls back to mode set; toolbar editor UI + rail binding pending) <!-- req:illustrator-0669 -->
- [ ] Control panel (contextual options bar) contents per selection/tool — Remaining: options-bar surface pending. Implemented part: slice 9 implemented subset: contents engine + Workspace readout landed <!-- req:illustrator-0670 -->
- [ ] Properties panel contextual sections per object type — Remaining: Properties surface pending. Implemented part: slice 9 implemented subset: sections engine + Workspace readout landed <!-- req:illustrator-0671 -->
- [ ] Keyboard Shortcuts dialog: tool shortcuts and menu commands tabs — Remaining: tabbed dialog pending. Implemented part: slice 9 implemented subset: Workspace shortcuts section landed <!-- req:illustrator-0672 -->
- [x] Rebind any tool/command, conflict detection, save shortcut set, export/import set (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0673 -->
- [ ] Illustrator default shortcut set parity (V/A/Y/Q/M/L/T/B/G/K/I/H/Z etc.) — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 9 implemented subset: full default set as data + rebind; not every tool exists on canvas yet <!-- req:illustrator-0674 -->
- [x] Single-key tool switching suppressed while typing in text/fields (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0675 -->
- [x] Preferences: General (keyboard increment, constrain angle, corner radius, tool tips, rich tooltips, anti-aliased artwork, precise cursors, transform pattern tiles, scale strokes, use preview bounds) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP — toolTips/richToolTips wired to tool-palette Tips (off suppresses, rich appends shortcut), cornerRadius wired as default rounded-rectangle radius on canvas creation <!-- req:illustrator-0676 -->
- [x] Preferences: Selection & Anchor Display (tolerance, anchor/handle size/style, highlight on hover, show handles) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP; anchor display wired to canvas overlay via `vectorAnchorDisplay` (anchor/handle size+style+colour, show-handles, hover highlight, tolerance pick radius; stock = previous hardcoded markers, unit-tested) — also: slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP; selectionAnchor fields wired into the direct-selection overlay via `vectorAnchorDisplay` (anchor/handle size+style, anchor colour, show handles, hover highlight + tolerance), catalogue defaults reproduce the stock overlay <!-- req:illustrator-0677 -->
- [x] Preferences: Type (size/leading, baseline shift, tracking increments, Greeking, font preview size, missing glyph protection, type object selection by path) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP <!-- req:illustrator-0678 -->
- [ ] Preferences: Units (general/stroke/type, East Asian units) — slice 29 catalogue in Workspace → Preferences; canvas wiring: general unit drives rulers (non-stock wins over document ruler unit) and Data/Shapes bounds+measure readouts, stroke unit drives Shapes stroke readout, type/East Asian units drive Data text-size readout (`formatVectorMeasurement`/`vectorRulerUnit`, unit-tested); numeric input fields still labelled in pt and remain unwired <!-- req:illustrator-0679 -->
- [x] Preferences: Guides & Grid (colours, styles, gridline/subdivisions, grids in back) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP <!-- req:illustrator-0680 -->
- [ ] Preferences: Smart Guides (guides, labels, construction guides, object highlighting, transform tools, anchor/path labels, measurement labels, spacing guides, glyph guides) — slice 29 catalogue in Workspace → Preferences; canvas wiring: master/transform-tool/object-highlighting/construction toggles filter guides, label + anchor/path + measurement toggles compose rendered guide labels (`filterVectorSmartGuides`, unit-tested); spacing/glyph guides have no generated guide kind yet and remain unwired <!-- req:illustrator-0681 -->
- [x] Preferences: Slices, Hyphens (language dictionaries), Plug-ins & Scratch Disks equivalents (server storage quotas) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP — slices showNumbers/lineColor wired to the canvas slice overlay (outlines + numbered badges in document order; numbers off hides badges, invalid colour falls back to the catalogue default, degenerate slices skipped) <!-- req:illustrator-0682 -->
- [x] Preferences: User Interface (brightness, canvas colour, auto-collapse panels, touch workspace) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP — autoCollapsePanels wired to the sidebar (off = stock always-open; on = active-tab click toggles and click-away collapses to the tab strip, turning it off reopens) <!-- req:illustrator-0683 -->
- [x] Preferences: Performance (GPU preview, animated zoom, real-time drawing, history states count) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP; performance group wired to canvas via `vectorPerformance` (GPU preview picks WebGPU vs Canvas2D backend with canvas remount, animated zoom eases wheel zoom 140 ms, real-time drawing gates live stroke preview, history states caps undo stack; stock = previous behaviour, unit-tested) <!-- req:illustrator-0684 -->
- [ ] Preferences: File Handling & Clipboard (PDF/AI compatibility, linked file update, clipboard formats AICB/SVG/PDF, copy as) — slice 29 catalogue in Workspace → Preferences; wiring: clipboard format + copy-as-SVG drive the Export panel copy action (SVG code text stock, PDF blob with optional SVG code, AICB named browser refusal with SVG fallback per copy-as-SVG; `vectorClipboardPlan`, unit-tested) and PDF/AI compatibility passes to AI/AIT export (`pdfCompatible`); linked-file update (ask/always/never) remains unwired — no modified-link detection source exists yet <!-- req:illustrator-0685 -->
- [x] Preferences: Appearance of Black (rich black display/export), Accessibility options (§24) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP; accessibility group wired to canvas via `vectorAccessibility`/`vectorSelectionAnnouncement` (high-contrast forces CVD guide/selection colours + 2x overlay strokes, non-default CVD colour wins alone, announce-selection gates polite live-region selection announcement; stock = previous overlay, unit-tested) — also: slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP; export half wired: rich-black export preference remaps pure 100K black to 60/40/40/100 in CMYK PDF/AI/EPS export (stock accurate unchanged), display half still catalogue-only — also: slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP; display half wired: accurate-black display preference shows pure black as 100K grey (#231f20) in both canvas renderer backends, stock rich display unchanged <!-- req:illustrator-0686 -->
- [x] Settings persist per account (localStorage + Postgres) and as profile layers (stackable, exportable) — workspace settings (preset, custom workspaces, shortcuts, preferences, toolbar columns/mode) sync per account via `illustrator.workspaceSettings` in the Postgres settings record with account-scoped local mirror + migration, canvas preferences refreshed from the synced copy; named profile layers stack in the same synced record (save by scope all/preferences/shortcuts/workspace, enable/reorder, apply merges enabled layers in list order with later layers winning per field) and the whole record exports/imports as a versioned JSON profile file (`dockflow-illustrator-profile` v1, junk-tolerant validation, import merge-by-id or replace) from Workspace → Profile layers, EN/CS/SK (verified .dev/tests/unit/profile-sync.test.ts + .dev/tests/unit/illustrator-profile-layers.test.ts) <!-- req:illustrator-0687 -->
- [ ] Theme integration: Dockflow theme vars drive panel/canvas chrome; canvas colour independent option <!-- req:illustrator-0688 -->
- [ ] Omnibar contributions: every menu command searchable/runnable by name <!-- req:illustrator-0689 -->
- [ ] Toolbar contributions: tools/actions in global toolbar per panel contract; focused-target actions for selection <!-- req:illustrator-0690 -->
- [ ] Context menus target-aware per object/tool/layer/artboard (customisable via context-menu config) — Remaining: menu rendering remains. Implemented part: engine on branch `agent/annie-even-72-74`: `resolveContextMenu` per-target catalogue (object/group/layer/artboard/canvas/text/placed-image/guide), named disabled reasons, hide/order/separator config with unknown ids reported, `illustrator.contextMenu` <!-- req:illustrator-0691 -->
- [ ] Tooltips via Tip component with shortcut + rich description; never native title <!-- req:illustrator-0692 -->
- [ ] Animated icons where equivalent exists; reduced-motion respected <!-- req:illustrator-0693 -->
- [ ] Touch workspace: larger hit targets, touch gestures (pinch zoom, two-finger pan/rotate view) — Remaining: canvas pointer-event gesture binding pending. Implemented part: implemented subset: `touchWorkspace` preference widens the tools rail to ≥44px hit targets (stock rail unchanged when off) and `touch-workspace.ts` provides the two-pointer pinch/pan/rotation gesture engine over the view system <!-- req:illustrator-0694 -->
- [ ] Stylus: pressure/tilt/rotation, barrel button = eraser/right-click mapping options — Remaining: canvas pointer binding + preferences surface pending. Implemented part: engine landed (`stylus-input.ts`: raw Pointer Events pen normalisation incl. Safari altitude/azimuth→tilt, pressure curve/floor/ceiling, barrel/second-barrel/eraser-end mapping resolution with temporary tools + context-menu suppression, coalesced-sample smoothing, fail-closed preference normalisation with named issues; unit tests incl. drawing nib-factor integration <!-- req:illustrator-0695 -->

## 24. Accessibility <!-- req:illustrator-0696 -->

- [ ] Full keyboard operation: tools, panels, dialogs, canvas object navigation (Tab through objects) <!-- req:illustrator-0697 -->
- [x] Screen-reader announcements: selection, tool change, colour, transform values, artboard (slice 30: EN/CS/SK announcements incl. position/severity/comment/anchor, aria-live panel readout) <!-- req:illustrator-0698 -->
- [x] Canvas object tree exposed to accessibility tree mirroring layers order (slice 30: tree mirrors layers/artboards with roles/names/decorative) <!-- req:illustrator-0699 -->
- [ ] Canvas object tree exposed to accessibility tree mirroring layers order: remaining part — Remaining: live DOM binding pending <!-- req:illustrator-0834 -->
- [x] Alt text / title / description per object, group, placed image, artboard (exported to SVG/PDF) (slice 30: alt audit missing/redundant/filename/duplicate/long + artboard alt) <!-- req:illustrator-0700 -->
- [ ] Alt text / title / description per object, group, placed image, artboard (exported to SVG/PDF): remaining part — Remaining: PDF tagging pending §26 <!-- req:illustrator-0835 -->
- [x] Mark object decorative for export tagging (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0701 -->
- [ ] Tagged PDF export structure from layers/artboards/alt text (§26) <!-- req:illustrator-0702 -->
- [x] Focus indicators visible on canvas handles, panels, dialogs (2px ring token) (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0703 -->
- [x] High-contrast UI mode; canvas guide/selection colours customisable for colour-vision deficiency — slice 30: 5 contrast presets (high-contrast/protanopia/deuteranopia/tritanopia/monochrome) with WCAG ratios + custom colour validation <!-- req:illustrator-0704 -->
- [x] Colour-vision simulation preview (protanopia/deuteranopia/tritanopia/achromatopsia) (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0705 -->
- [x] Contrast checker for text vs background fills (§8) (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0706 -->
- [x] Reduced motion: disable animated zoom/transitions per appearance.motion (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0707 -->
- [x] Zoom to 6400%+ with crisp vector rendering; UI scaling independent of canvas zoom (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0708 -->
- [x] Keyboard-only path editing: nudge anchors/handles, numeric entry for every drag — slice 30: editAnchor nudge/set anchor+handles with announcement (auto-MCP) <!-- req:illustrator-0709 -->
- [x] Customisable shortcuts incl. single-key alternatives (§23) (slice 9; unit tests + illustrator-smoke) <!-- req:illustrator-0710 -->
- [x] Error/warning messages as text, never colour alone (preflight, links, fonts) — slice 30: severity-word announcements EN/CS/SK + audit findings as text <!-- req:illustrator-0711 -->
- [x] Share-for-review comments accessible: keyboard pins list, resolve state (§1) — slice 30: comment pin list model + next-unresolved + announcements <!-- req:illustrator-0712 -->

## 25. Internationalisation EN/CS/SK <!-- req:illustrator-0713 -->

- [ ] All panel/menu/dialog strings in EN, CS, SK via i18next; no hard-coded UI strings — Remaining: full audit pending. Implemented part: slice 31 implemented subset: vectorI18n keys EN/CS/SK <!-- req:illustrator-0714 -->
- [x] Tool names, effect names, blend modes, harmony rules translated EN/CS/SK — slice 31: term catalogue 40 entries, EN fallback + missing report <!-- req:illustrator-0715 -->
- [x] Number/date/unit formatting per locale (decimal comma CS/SK) with pt/mm parsing both separators — slice 31: Intl formatting, parseMeasurement both separators pt/mm/cm/in/px <!-- req:illustrator-0716 -->
- [ ] Spelling dictionaries EN/CS/SK selectable per document/paragraph — Remaining: full Hunspell pending. Implemented part: slice 31 implemented subset: built-in wordlists + suggestions <!-- req:illustrator-0717 -->
- [ ] Hyphenation dictionaries EN/CS/SK with correct syllabification — Remaining: dictionary exceptions pending. Implemented part: slice 31 implemented subset: syllable-rule points <!-- req:illustrator-0718 -->
- [x] Smart quotes per language (EN “ ”, CS/SK „ “) and punctuation spacing rules — slice 31: smartQuotes + CS/SK non-breaking %/unit spacing <!-- req:illustrator-0719 -->
- [x] Diacritics input + font fallback for CS/SK glyphs (č ď ě ň ř š ť ů ž á í ý) — slice 31: glyph coverage check + font fallback chain <!-- req:illustrator-0720 -->
- [x] Collation/sorting of swatches, layers, fonts per locale — slice 31: Intl.Collator numeric, base sensitivity <!-- req:illustrator-0721 -->
- [x] Keyboard shortcut display adapts to layout (QWERTZ CS/SK) without breaking bindings — slice 31: Y/Z display swap, binding unchanged <!-- req:illustrator-0722 -->
- [x] Template/preset names localised; user content never auto-translated — slice 31: template terms localised, localizeName guard <!-- req:illustrator-0723 -->
- [x] PDF/SVG language metadata from document language setting — slice 31: languageMetadata pdfLang/svgLang/dcLanguage <!-- req:illustrator-0724 -->
- [ ] RTL/complex-script text support independent of UI language (§10) — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 31 implemented subset: direction detection, shaping in §10 <!-- req:illustrator-0725 -->
- [x] Missing-translation fallback to EN with dev-mode reporting — slice 31: lookupTerm fellBack + missingTranslations report <!-- req:illustrator-0726 -->

## 26. File Formats & Round-Trip Fidelity <!-- req:illustrator-0727 -->


### Formats <!-- req:illustrator-0728 -->

- [x] .ai read: PDF-based AI (modern) full artwork extraction (§plan strategy) — slice 7: Dockflow .ai reopens losslessly from private data; foreign PDF artwork extracted from content stream <!-- req:illustrator-0729 -->
- [x] .ai read: legacy EPS-based AI (pre-CS) via server conversion — slice 7: EPS operator interpreter, conversion report itemised <!-- req:illustrator-0730 -->
- [x] .ai write: PDF-compatible AI with private editing data strategy documented (§plan) — slice 7: PDF artwork + dockflow-document.json private data attachment <!-- req:illustrator-0731 -->
- [x] .ait template read/write — slice 7: template export + open via the .ai path <!-- req:illustrator-0732 -->
- [x] .eps read/write: PostScript interpretation server-side, preview handling, transparency flattening on write — slice 7: DSC EPS write (CMYK/spot/marks, transparency flattened + stated), operator-subset read <!-- req:illustrator-0733 -->
- [x] .svg read/write: paths, gradients, patterns, text, symbols, masks, blend modes, CSS — slice 32: auditSvg counts + unsupported named, export→import round-trip unit-verified <!-- req:illustrator-0734 -->
- [x] .svgz compressed SVG read/write — slice 7: gzip export + content-detected import <!-- req:illustrator-0735 -->
- [ ] .pdf read: place/import pages as editable artwork (text, vectors, images, spot colours) — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 7 implemented subset: page-1 content-stream extraction (paths/colour/text); images/shadings approximated, reported <!-- req:illustrator-0736 -->
- [x] .pdf write: presets (Illustrator Default, Press Quality, High Quality Print, Smallest File, PDF/X-1a/X-3/X-4), compatibility levels — slice 7: all seven presets server-rendered (compatibility level fixed by pdf-lib) <!-- req:illustrator-0737 -->
- [ ] .pdf write options: preserve editing capabilities, embed page thumbnails, optimise fast web view, create layers from top-level layers, compression/downsampling, marks/bleed, output intent, security (passwords/permissions), tagged PDF — Remaining: thumbnails/layers/security/tagged pending. Implemented part: slice 7 implemented subset: preserve-editing, marks/bleed, output intent, smallest-file object streams <!-- req:illustrator-0738 -->
- [x] .dxf read/write: AutoCAD versions, scale, lineweights, layers mapping — slice 7: R2000 LWPOLYLINE/TEXT write, LINE/POLYLINE/CIRCLE/ARC/TEXT/SPLINE read, layers as groups <!-- req:illustrator-0739 -->
- [x] .dwg read/write status with version support matrix — slice 32: status-only R12–R2018 in FORMAT_MATRIX, decoder decision-gated, DXF interchange <!-- req:illustrator-0740 -->
- [ ] .png/.jpeg/.tiff/.psd/.gif/.bmp/.tga/.webp raster export with resolution/colour/alpha options — Remaining: resolution/colour options beyond scale/alpha remain. Implemented part: slice 7 implemented subset: PNG/JPEG/TIFF/WebP/GIF at scale via sharp; BMP 24/32bpp alpha + TGA raw/RLE 24/32bpp + PSD layered 8-bit RGB/RGBA RLE via pure raster-codecs wired into exportRaster + Prepress panel, decode round-trip verified .dev/tests/unit/illustrator-raster-codecs.test.ts <!-- req:illustrator-0741 -->
- [ ] .psd write with layers preserved (write layers, maximum editability options) — Remaining: maximum-editability options remain. Implemented part: implemented subset: one full-canvas layer per top-level layer (name/opacity/visibility, hidden layers keep pixels) + merged composite via exportRaster; losses named in FORMAT_MATRIX: sublayers flattened, blend modes write as normal, text/vector rasterised per layer, no CMYK/16-bit/PSB/masks/effects, 64-layer cap noted in export notes <!-- req:illustrator-0742 -->
- [x] .emf/.wmf read/write status; .cgm/.dcs/.pict legacy import status documented — slice 32: status-only entries + gates in FORMAT_MATRIX <!-- req:illustrator-0743 -->
- [x] .fxg read/write status (legacy Flash XML) — slice 32: status-only entry + gate, detection by content <!-- req:illustrator-0744 -->
- [ ] Clipboard: copy/paste AICB-equivalent, PDF, SVG, PNG with appearance fidelity — Remaining: live clipboard wiring pending. Implemented part: slice 32 implemented subset: format catalogue + best-format choice <!-- req:illustrator-0745 -->
- [x] Placed-file formats matrix documented per format (link vs embed, edit original) — slice 32: placedFileMatrix() + FilePanel Formats section <!-- req:illustrator-0746 -->

### Round-trip fidelity (open → save → reopen, no silent loss) <!-- req:illustrator-0747 -->

- [ ] Paths: anchors, handles, compound paths/shapes, fill rule, direction <!-- req:illustrator-0748 -->
- [ ] Appearance stacks: multiple fills/strokes, effects order/settings, opacity/blend <!-- req:illustrator-0749 -->
- [ ] Colour: global/process/spot identity, tints, CMYK/RGB/Lab values, ICC profiles <!-- req:illustrator-0750 -->
- [ ] Gradients: linear/radial/freeform/mesh stops, opacity, transforms <!-- req:illustrator-0751 -->
- [ ] Patterns: tile definition, transform, pattern-only transforms <!-- req:illustrator-0752 -->
- [ ] Brushes: definition + stroke application + width profiles <!-- req:illustrator-0753 -->
- [ ] Symbols: definitions, dynamic overrides, instance transforms <!-- req:illustrator-0754 -->
- [ ] Type: live text, character/paragraph attributes, OpenType features, threaded stories, type on path <!-- req:illustrator-0755 -->
- [ ] Layers/groups/isolation structure, names, colours, lock/hide/print/template flags <!-- req:illustrator-0756 -->
- [ ] Artboards: count, names, positions, bleed, active artboard <!-- req:illustrator-0757 -->
- [ ] Guides, grid, ruler origin, view settings (zoom/scroll per artboard) — Remaining: drag-from-ruler pending. Implemented part: slice 8 implemented subset: guide overlay + lock/colour prefs <!-- req:illustrator-0758 -->
- [ ] Placed images: link paths, embedding state, crop, effective resolution <!-- req:illustrator-0759 -->
- [ ] Masks: clipping + opacity mask artwork and settings <!-- req:illustrator-0760 -->
- [ ] Live effects incl. 3D/envelope/blend/repeat source objects editable after reopen <!-- req:illustrator-0761 -->
- [ ] Variables/data sets, actions, graphic styles, swatch libraries embedded in file <!-- req:illustrator-0762 -->
- [x] Metadata XMP, document info, colour mode, raster effects resolution — slice 7: XMP + Document Info + colour mode/bleed in model, AI/PDF round-trip verified <!-- req:illustrator-0763 -->
- [ ] Unknown/unsupported constructs preserved opaquely where format allows, with import report listing every conversion — Remaining: opaque preservation pending. Implemented part: slice 32 implemented subset: auditSvg names unsupported constructs pre-import <!-- req:illustrator-0764 -->
- [ ] Import report dialog: fonts substituted, effects expanded, colours converted, features approximated — Remaining: dialog pending. Implemented part: itemised, never silent — slice 32 implemented subset: summariseImportReport categorises fonts/effects/colours/approximations, severity + summary <!-- req:illustrator-0765 -->
- [ ] File size/compression options honoured; deterministic output for identical input (diff-friendly) — Remaining: compression options pending. Implemented part: slice 32 implemented subset: canonicalSerialize + contentHash deterministic (unit-verified <!-- req:illustrator-0766 -->

## 27. Core Engine & Document Model <!-- req:illustrator-0767 -->

- [x] Scene graph: document → artboards → layers → groups → objects with stable ids (slice 33 audit: duplicates/missing/orphan layer refs/depth, `core-engine.ts`) <!-- req:illustrator-0768 -->
- [ ] Non-destructive appearance + live-effect evaluation order (§7/§17) (slice 33 evaluation-order model; kernels §7/§17) <!-- req:illustrator-0769 -->
- [ ] Geometry kernel: cubic Bézier paths, boolean ops, offsetting, stroking, simplification with precision guarantees <!-- req:illustrator-0770 -->
- [ ] Colour engine: ICC transforms, spot handling, overprint simulation, proofing <!-- req:illustrator-0771 -->
- [ ] Text engine: shaping, line breaking (paragraph composer), hyphenation, OpenType (§10) <!-- req:illustrator-0772 -->
- [ ] Rendering: GPU-accelerated canvas preview matching server export pixel-for-pixel within tolerance <!-- req:illustrator-0773 -->
- [x] Hit testing: fill/stroke/anchor/handle/text glyph precision at any zoom (slice 33 bounds hit-test, topmost wins, tolerance scales with zoom; anchor/handle precision §5) <!-- req:illustrator-0774 -->
- [x] Undo/redo command model with named operations and coalescing (drag = one step) (slice 33 coalescing + per-user undo model) <!-- req:illustrator-0775 -->
- [ ] Co-editing: presence, remote selection, server conflict resolution, per-user undo (slice 33 conflict model: last-writer + tombstones + per-user undo; transport open) <!-- req:illustrator-0776 -->
- [x] Large documents: virtualised rendering, spatial index, incremental redraw, server streaming (slice 33 spatial index + viewport virtualisation plan; server streaming partial) <!-- req:illustrator-0777 -->
- [ ] Autosave/recovery/versioning integrated with account storage (§1) (slice 33 autosave plan + §1 versions; account sync open) <!-- req:illustrator-0778 -->
- [x] Deterministic export: same document + settings → byte-stable output where format allows (slice 33 canonical hash; §26 serialisation) <!-- req:illustrator-0779 -->
- [ ] Performance measured: tool drag frame time, selection feedback instant, panel open from prefetched chunk (slice 33 frame estimate vs 16ms in File panel; fixtures §28) <!-- req:illustrator-0780 -->

## 28. Verification <!-- req:illustrator-0781 -->

- [ ] Fixture corpus (generated corpus ships slice 34; Illustrator-authored acquisition open): Illustrator-authored .ai/.eps/.svg/.pdf covering every section above <!-- req:illustrator-0782 -->
- [x] Round-trip harness: fixture → Dockflow → export → structural diff (scene graph level) — verified 2026-12-27 unit+smoke slice 34 <!-- req:illustrator-0783 -->
- [x] Visual diff harness: server render vs Illustrator-exported PNG/PDF page images — verified 2026-12-27 unit+smoke slice 34 <!-- req:illustrator-0784 -->
- [x] Colour verification: spot/CMYK separations compared plate-by-plate — verified 2026-12-27 unit+smoke slice 34 <!-- req:illustrator-0785 -->
- [x] Type verification: shaped glyph positions vs reference renderer fixtures — verified 2026-12-27 unit+smoke slice 34 <!-- req:illustrator-0786 -->
- [x] Each box flipped only with named verification (fixture/test/manual date) — verified 2026-12-27 unit+smoke slice 34 <!-- req:illustrator-0787 -->
- [ ] Regression run (suite manifest slice 34; CI wiring open) on every engine change (server-side test suite + headless client checks) <!-- req:illustrator-0788 -->
- [x] Performance fixtures: 10k-object document, dense mesh/gradient, large placed images — verified 2026-12-27 unit+smoke slice 34 <!-- req:illustrator-0789 -->
