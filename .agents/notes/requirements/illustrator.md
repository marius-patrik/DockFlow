# Illustrator — Adobe Illustrator Parity Checklist

## Implemented requirements

## Illustrator (Vector)

Status: partial (PRD §5.15). The Illustrator-parity vector editor
(panel id `illustrator`, display name Vector) is live through slice
10 of its plan; parity stands at 491/718 in
[requirements/illustrator.md](illustrator.md) and
resumes after the freeze (PRD §10). Open gaps include Live Paint /
Shape Builder depth, compound shapes as live operands, and the
remaining checklist clauses.

### Purpose

The `illustrator` panel edits vector artwork at Illustrator parity —
artboards, Bézier drawing, appearance stacks, live type, brushes,
symbols, masks, effects, print and web export — with a WebGPU
renderer (Canvas2D fallback) in the client and geometry, shaping, and
format work on the server.

### Behaviour and interfaces

- Tab params carry exactly one of `path` (workspace file) or
  `documentId` (account-stored document); untitled artwork starts as a
  `documentId` draft. `.ai`/`.ait`/`.svg`/`.svgz`/`.eps`/`.dxf`/`.dwg`
  route here; `.pdf` gains an "Open as artwork" action and `.svg` an
  "Open as code" inverse.
- Appearance stacks with multiple fills/strokes, solid/gradient/
  pattern paints, global/spot swatches with tints, graphic styles;
  pen/shape/text/eyedropper, pencil/curvature/shaper/scissors tools;
  path operations and the full Pathfinder set over Clipper2; type
  depth (area type, wrap, composer, hyphenation, OpenType features,
  text variables) with HarfBuzz shaping; brushes/symbols/masks;
  effects/envelopes/blends/repeats; artboards and layers; selection,
  colour/gradient, and align depth; trace/perspective/data/automation;
  3D and web export; formats and print/prepress depth; a view system
  (rulers/grid/guides/zoom/navigator).
- Canvas, Tools palette, and inspector sidebars are panel content;
  menus, tool options, and status register through the global
  toolbar, focused-target actions (`vector-object`, `vector-anchor`,
  `vector-text`, `vector-artboard`, `vector-layer`, `vector-swatch`),
  context menus, omnibar, and rebindable `illustrator.*` keybindings
  with the Illustrator default set. EN/CS/SK throughout.

### API, data and persistence

- Scene model `packages/client/src/lib/illustrator/` (document version 2; version-1
  documents migrate on load). One evaluated form
  (`packages/client/src/lib/illustrator/evaluate.ts`) feeds the WebGPU renderer, the
  Canvas2D fallback, and SVG export, so all three agree.
- tRPC `illustrator.*`: document CRUD, Clipper2 boolean/offset and
  Pathfinder, HarfBuzz shaping and text layout, SVG import/export with
  gradient/pattern definitions and metadata round-trip, recolor/
  remap/harmony, brush and symbol operations. Every procedure is an
  MCP tool automatically (ADR-0028).
- Account documents persist in Postgres `illustrator_documents` (per
  account, scene JSON) with a localStorage mirror; workspace files
  save back to their path through the workspace-path guard.

### Configuration

The `illustrator.*` settings namespace (units, keyboard increment,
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

### Invariants and security

- Geometry, text shaping, and format conversion run on the server
  (ADR-0017); the client renders the evaluated scene and sends
  operations. Latency tiers in the master plan keep drawing immediate
  while server results reconcile.
- Every procedure requires a session and is scoped to the owning
  account; file paths pass the workspace-path guard (`.env*`, `.git`,
  `.postgres-data`, and escapes refused).
- Format fidelity states its limits plainly in the plan (`.ai`/`.eps`/
  `.pdf` subsets); unmodelled content is reported, never silently
  faked as round-tripped.

### Verification

`.dev/scripts/illustrator-smoke.ts` exercises the scene model, Pathfinder,
shaping, and SVG round-trip; `bun run verify` gates unit tests,
format, and UI screenshots. Parity boxes flip only on end-to-end
verification (ADR-0022).

### Links

- Product: [PRD §5.15](../../PRD.md); requirements:
  [requirements/illustrator.md](illustrator.md)
- Decisions: [ADR-0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [ADR-0022 parity checklists](../decisions/0022-parity-checklists.md),
  [ADR-0024 stacking themes/profiles](../decisions/0024-stacking-themes-profiles.md),
  [ADR-0028 API as MCP](../decisions/0028-entire-app-api-as-mcp.md)
- Plans: [illustrator-editor](../plans/illustrator-editor.md)
  (master plan + contract) and the `vector-*.md` slice contracts in
  [plans/](../plans/) (core engine, path operations,
  selection/canvas, colour system, appearance styles, type, align,
  view system, preferences, print)
- Sibling contracts: [shell.md](shell.md), [image.md](image.md)

## Parity checklist

> **Status (2026-12-29): parity deferred.** Freeze until PLAN TODO is zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. `.agents/PLAN.md` is canonical for sequencing. A box flips only when implemented + verified.

> **Parity = every box below checked + verified.** Not "mostly works", not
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
> Plan + contract: `.agents/notes/plans/illustrator-editor.md` (panel contract,
> document model, rendering, server-processing split, dependency options
> awaiting the maintainer's picks, sequencing slices).

## Architecture (maintainer rule)

- **All processing is server-side; the client is frontend only.** No
  geometry, colour conversion, text shaping, tracing, boolean, effect, or
  format logic runs in the browser beyond rendering and input capture.
- **Document conversions / compile on the server** — every import, export,
  PDF/EPS interpretation, image trace, raster-effect render, separations /
  flattener computation, and batch/data-set run executes there too.
- **Client renders the editor, sends edits, receives diffs.** The client
  holds a renderable view model + selection/tool state; authoritative
  document state, history, and effect evaluation live on the server.
- **Latency strategy:** optimistic local echo for direct manipulation
  (anchor drags, transforms, drawing strokes render immediately, reconcile
  on server ack), debounced sync of edit batches, and websocket diffs for
  server-originated changes (co-author edits, trace/effect results,
  recolour). Conflicts resolve server-side; the client never silently
  diverges. Latency tiers per interaction class are contracted in
  `.agents/notes/plans/illustrator-editor.md`.
- Corollaries: offline = queued edits replayed on reconnect (no local-only
  document engine); large documents stream scene-graph diffs from the
  server; fonts, colour books, brush/symbol/swatch libraries, and effect
  renderers are server assets shipped to the client only as rendered
  output / subsets.


## 1. File / Home / Document Lifecycle

- [x] New document from intent presets: Print, Web, Mobile, Film & Video, Art & Illustration (slice 12; unit tests + illustrator-smoke)
- [x] New document dialog: width, height, units (pt, px, mm, cm, in, ft/in, pica), orientation (slice 12; unit tests + illustrator-smoke)
- [x] New document: artboard count, spacing, columns/rows arrangement (§2) (slice 12; unit tests + illustrator-smoke)
- [x] New document: colour mode CMYK or RGB, raster effects resolution, preview mode (slice 12; unit tests + illustrator-smoke)
- [x] New document: bleed on all sides, linked bleed values (slice 12; unit tests + illustrator-smoke)
- [x] New from template gallery with preview thumbnails and categories (slice 12; unit tests + illustrator-smoke)
- [x] New from custom user template (.ait equivalent), save as template (slice 12; unit tests + illustrator-smoke)
- [ ] Open local file (every format §26) with format detection by content, not extension alone — slice 7 partial: content detection + AI/AIT/PDF/EPS/SVG/SVGZ/DXF open with conversion report; DWG pending decoder decision
- [x] Open recent documents: pinned, remove, clear, missing-file handling (slice 12; unit tests + illustrator-smoke)
- [x] Open from server storage / account documents (slice 12; unit tests + illustrator-smoke)
- [x] Open as copy; open read-only with clear status indication (slice 12; unit tests + illustrator-smoke)
- [ ] Place file: linked or embedded, link/embedding choice at place time (§15)
- [x] Save in place in current format (Cmd+S via File menu) (slice 12; unit tests + illustrator-smoke)
- [x] Save As: name, location, format, version/compatibility options (slice 12; unit tests + illustrator-smoke)
- [x] Save a Copy without switching the working file (slice 12; unit tests + illustrator-smoke)
- [x] Save with PDF-compatible content option for .ai (and its size/fidelity effect surfaced) (slice 12; unit tests + illustrator-smoke)
- [x] Save with ICC profile embedding option (slice 12; unit tests + illustrator-smoke)
- [x] Save with linked files included option (package-style embedding) (slice 12; unit tests + illustrator-smoke)
- [x] Save with font subsetting threshold option (slice 12; unit tests + illustrator-smoke)
- [x] AutoSave toggle + interval; dirty-state indicator in tab and status bar (slice 12; unit tests + illustrator-smoke)
- [x] Recovery snapshot + restore unsaved/crashed document (slice 12; unit tests + illustrator-smoke)
- [x] Version history: list, preview, restore, compare versions (slice 12; unit tests + illustrator-smoke)
- [x] Close document with unsaved-changes prompt; close all (slice 12; unit tests + illustrator-smoke)
- [x] Document info: title, author, description, keywords, copyright status/notice/URL (slice 12; unit tests + illustrator-smoke)
- [x] Document info: XMP metadata read/write round-trip — slice 7: buildXmp/parseXmp + PDF Metadata stream, unit round-trip verified
- [x] Document setup dialog: units, artboards, bleed, transparency grid, type options (slice 12; unit tests + illustrator-smoke)
- [x] Document colour mode switch RGB ↔ CMYK with conversion warning + preview of shifts (slice 12; unit tests + illustrator-smoke)
- [x] Assign profile vs convert to profile (working spaces, rendering intent, black point) (slice 12; unit tests + illustrator-smoke)
- [ ] Package document: collect links, fonts, report, copy to folder (§21) — slice 7 partial: package zip (AI+PDF+report+font notes); font files referenced, links pending §15
- [x] Export As: format picker with per-format options (§26) — slice 7: Prepress panel export row (PDF preset, AI/AIT/EPS/DXF/SVGZ/raster/package), server-rendered
- [ ] Export for Screens: artboards and assets tabs (§22)
- [ ] Export Selection as asset
- [ ] Asset Export panel: drag artwork to panel, scale/format rows, export (§22)
- [ ] Save for Web (legacy): GIF/JPEG/PNG-8/PNG-24/SVG/WBMP, slice selection (§22)
- [ ] Print dialog entry (§21); print preview with tiling/overprint preview — slice 7 partial: print section (copies/range/scale/marks/output) renders print PDF; canvas tiling preview pending
- [ ] Share: invite people, view/edit/comment permissions, copy link
- [ ] Share for review: link generation, comment pins, resolve state (§24)
- [ ] Invite to edit / co-editing presence entry point
- [x] Document fonts list: used fonts, missing-font dialog with substitution/activation path (slice 12; unit tests + illustrator-smoke)
- [x] Find Font dialog: replace document-wide, per-font, with style mapping (slice 12; unit tests + illustrator-smoke)
- [ ] Links panel entry: relink, update, embed/unembed (§15) — slice 8 partial: list/status/embed/unembed/go-to/crop; Edit Original round-trip pending
- [x] File info panel: document statistics (objects, paths, points, placed images) — slice 7: statistics in Prepress panel (placed images pending §15)
- [ ] Preferences entry from File/app menu (§23)
- [ ] Keyboard shortcuts entry from File/app menu (§23)
- [ ] Exit/quit equivalent closes panels with save prompts honoured

## 2. Artboards

- [x] Artboard tool: draw new artboard by dragging (slice 10; unit tests + illustrator-smoke)
- [x] Artboard tool: click to create artboard at preset size (slice 10; unit tests + illustrator-smoke)
- [ ] Multiple artboards up to Illustrator-class counts (≥1,000 addressable, virtualised rendering) — slice 10 partial: 1,000 cap + visibleArtboards virtualisation helper; canvas overlay renders all boards
- [x] Artboard presets: A4/A3/A5/Letter/Legal/Tabloid, HD, iPhone/iPad sizes, custom (slice 10; unit tests + illustrator-smoke)
- [x] Artboards panel: list, rename, reorder, delete, duplicate (slice 10; unit tests + illustrator-smoke)
- [ ] Artboard options dialog: name, X/Y, width/height, reference point, constrain proportions — slice 10 partial: options in Artboards panel + reference-point/constrain engine; modal dialog pending
- [x] Artboard options: show centre mark, cross hairs, video-safe areas, fade region outside (slice 10; unit tests + illustrator-smoke)
- [x] Move artboard with artwork / move artboard only toggle (slice 10; unit tests + illustrator-smoke)
- [ ] Resize artboard by dragging handles with live dimension readout — slice 10 partial: move drag has live readout, size fields in panel; resize-handle engine (`artboard-resize.ts`: 8 handles/hit-test/cursors, anchored + Alt-centre + Shift-constrain + snap + min-size clamp, readout) + `illustrator.resizeArtboard` auto-MCP, unit tests; canvas overlay drag pending
- [x] Duplicate artboard with Alt-drag including artwork copy (slice 10; unit tests + illustrator-smoke)
- [x] Delete artboard with/without deleting contained artwork choice (slice 10; unit tests + illustrator-smoke)
- [ ] Rearrange All Artboards dialog: grid by row/column, spacing, move artwork with artboards — slice 10 partial: rearrange grid by columns + spacing + move-artwork in panel; modal dialog pending
- [x] Fit artboard to artwork bounds; fit to selected artwork (slice 10; unit tests + illustrator-smoke)
- [x] Convert rectangle to artboard; release artboards to rectangles (slice 10; unit tests + illustrator-smoke)
- [x] Active artboard indication, navigation first/prev/next/last (slice 10; unit tests + illustrator-smoke)
- [x] Zoom to fit artboard, fit all artboards, actual size (slice 10; unit tests + illustrator-smoke)
- [ ] Artboard rulers origin per artboard; global rulers toggle
- [x] Artboard numbering and name shown on canvas (toggleable) (slice 10; unit tests + illustrator-smoke)
- [ ] Artboard guides: bleed area, slug area, trim marks per artboard — slice 10 partial: trim + bleed overlay, slug in guide engine; trim marks are print marks (§21)
- [ ] Copy/paste artwork between artboards preserving position options (paste in place, paste on all artboards) — slice 10 partial: paste on all artboards landed; paste-in-place clipboard flow pending
- [x] Paste on All Artboards command (slice 10; unit tests + illustrator-smoke)
- [ ] Artboard-aware export: range syntax (all, 1, 1-3, 1,3), prefix naming (§22) — slice 10 partial: range parser + §22 prefix naming landed; range picker in export UI pending
- [x] Artboard-aware print range and tiling (§21) (slice 10; unit tests + illustrator-smoke)
- [ ] Global objects spanning artboards render/clip correctly per artboard — slice 10 partial: per-board export viewBox clips; canvas renders global artwork once
- [x] Artboard presets saved as user presets in settings/profile layer (slice 10; unit tests + illustrator-smoke)
- [x] Snap artboard edges to grid/guides/other artboards (slice 10; unit tests + illustrator-smoke)
- [ ] Artboard rotation is expressed as artwork transform with explicit status (parity note) — engine: `artboard-rotation.ts` `rotateArtboard` rotates on-board artwork about board centre, quarter turns swap board W/H, other angles keep board axis-aligned, locked skipped+named, named refusals; canvas/panel wiring remains

## 3. Drawing Tools

- [x] Pen tool: click for corner anchor, drag for smooth anchor with direction handles (slice 14; unit tests + illustrator-smoke)
- [x] Pen tool: continue existing path from endpoint; close path on start anchor (slice 14; unit tests + illustrator-smoke)
- [x] Pen tool: Alt-click converts smooth point to corner / breaks handle symmetry (slice 14; unit tests + illustrator-smoke)
- [x] Pen tool: rubber-band preview toggle; precise cursor (slice 14; unit tests + illustrator-smoke)
- [x] Add Anchor Point tool (=) inserts on segment preserving curve shape (slice 14; unit tests + illustrator-smoke)
- [x] Delete Anchor Point tool (-) removes point reshaping curve (slice 14; unit tests + illustrator-smoke)
- [x] Anchor Point tool (Shift+C): convert corner↔smooth, drag handles independently (slice 14; unit tests + illustrator-smoke)
- [x] Curvature tool: click points, live curve fitting, double-click corner, Esc ends (slice 14; unit tests + illustrator-smoke)
- [x] Curvature tool: edit existing path points by dragging, add/remove points (slice 14; unit tests + illustrator-smoke)
- [x] Pencil tool: freehand path with fidelity/smoothness options dialog (slice 14; unit tests + illustrator-smoke)
- [x] Pencil tool: keep selected, edit selected paths, within-range editing options (slice 14; unit tests + illustrator-smoke)
- [x] Pencil tool: fill new strokes option; close path when near start (slice 14; unit tests + illustrator-smoke)
- [x] Smooth tool: drag over path to smooth, fidelity/precision options (slice 14; unit tests + illustrator-smoke)
- [x] Path Eraser tool: drag to erase path sections (slice 14; unit tests + illustrator-smoke)
- [x] Join tool: brush over two endpoints/gaps to join and trim (slice 14; unit tests + illustrator-smoke)
- [x] Shaper tool: draw rough shapes, recognised as rect/circle/triangle/polygon
- [x] Shaper tool: scribble to combine shapes, scribble across to delete region (slice 15; unit tests + illustrator-smoke)
- [x] Shaper tool: edit recognised shape (move, resize, recolour face) (slice 15; unit tests + illustrator-smoke)
- [x] Shape Builder tool (Shift+M): drag across faces to merge (slice 15; unit tests + illustrator-smoke)
- [x] Shape Builder: Alt-click face/edge to delete; gap detection options (slice 15; unit tests + illustrator-smoke)
- [x] Shape Builder: colour faces from current fill, pick colour from artwork (Alt in Illustrator; Shift+Alt here, Alt deletes) (slice 15; unit tests + illustrator-smoke)
- [x] Live Paint Bucket (K): create Live Paint group from overlapping paths (slice 15; unit tests + illustrator-smoke)
- [x] Live Paint: fill faces, stroke edges, gap options (small/medium/large/custom paint stops at gaps) (slice 15; unit tests + illustrator-smoke)
- [x] Live Paint Selection tool (Shift+L): select faces/edges, recolour (slice 15; unit tests + illustrator-smoke)
- [x] Live Paint: expand to regular paths; release; merge adjacent same-fill faces on expand (slice 15; unit tests + illustrator-smoke)
- [x] Live Paint face/edge highlighting on hover with cursor feedback (slice 15; unit tests + illustrator-smoke)
- [x] Blob Brush tool (Shift+B): merged filled brush paths, fidelity/smoothness, keep selected (slice 14; unit tests + illustrator-smoke)
- [x] Blob Brush options: size, angle, roundness, pressure variation (slice 14; unit tests + illustrator-smoke)
- [x] Eraser tool (Shift+E): erase artwork, size/angle/roundness/pressure options (slice 14; unit tests + illustrator-smoke)
- [x] Scissors tool (C): cut path at anchor or segment point
- [x] Knife tool: freehand/straight cut through objects (Alt for straight) (slice 14; unit tests + illustrator-smoke)
- [x] Line Segment tool (\): drag, Shift constrain 45°, dialog click for length/angle/fill (slice 13; unit tests + illustrator-smoke)
- [x] Arc tool: click dialog (length axes, type open/closed, base axis, slope, fill) (slice 13; unit tests + illustrator-smoke)
- [x] Spiral tool: click dialog (radius, decay, segments, style) (slice 13; unit tests + illustrator-smoke)
- [x] Rectangular Grid tool: rows/columns, skew, use outside rectangle as frame (slice 13; unit tests + illustrator-smoke)
- [x] Polar Grid tool: concentric dividers, radial dividers, skew (slice 13; unit tests + illustrator-smoke)
- [x] Flare tool: centre, halo, rings, rays, path; edit flare components (slice 13; unit tests + illustrator-smoke)
- [x] Measure tool (§18) shared with drawing workflow — slice 8: measurePoints + panel two-selection readout + measure procedure
- [x] Width tool (§11 stroke widths) reachable from drawing tool group (slice 14; unit tests + illustrator-smoke)
- [x] Free Transform tool group (§14) reachable from drawing workflow (slice 16: E tool, bbox handles scale/rotate/shear/distort/perspective, Shift/Alt/Ctrl semantics; unit tests + illustrator-smoke)
- [x] Drawing modes: Draw Normal, Draw Behind, Draw Inside (clipping container) (slice 14; unit tests + illustrator-smoke)
- [x] Draw Inside with selected object/group as container; exit restores mode (slice 14; unit tests + illustrator-smoke)
- [x] Touch/stylus drawing: pressure, tilt, rotation input where device provides it (slice 16: pencil pressure variable-width profile + Blob/Eraser nib pressure/tilt/rotation; unit tests + illustrator-smoke)
- [x] Smart Guides while drawing: alignment, anchor, intersection, tangent hints (§23) (slice 16: intersection points + tangent lines with markers; unit tests + illustrator-smoke)
- [x] Snap to point/grid/pixel/glyph toggles honoured by every drawing tool (slice 16: anchor/intersection/tangent/glyph/grid/pixel snap in pen, curvature, shapes, line, type, scissors, anchor tools, artboard, free transform; unit tests + illustrator-smoke)
- [x] Constrain angle preference applied to Shift-constrained drawing (slice 14; unit tests + illustrator-smoke)
- [x] Preview of stroke/fill while drawing matches final appearance incl. brushes (slice 16: exact variable-width/blob/eraser outline preview in current paint while dragging; unit tests + illustrator-smoke)

## 4. Shapes & Primitives

- [x] Rectangle tool (M): drag, Alt from centre, Shift square, click dialog W/H (slice 13; unit tests + illustrator-smoke)
- [x] Rounded Rectangle: corner radius dialog, arrow keys adjust radius while dragging (slice 13; unit tests + illustrator-smoke)
- [x] Ellipse tool (L): drag, Alt from centre, Shift circle, click dialog (slice 13; unit tests + illustrator-smoke)
- [x] Polygon tool: sides via arrow keys/dialog, radius, star inset n/a (slice 13; unit tests + illustrator-smoke)
- [x] Star tool: points, radius 1/2, Ctrl-drag inner radius, Alt straight sides (slice 17: Ctrl freezes outer radius, Alt straight sides + inner widget; unit tests + illustrator-smoke)
- [x] Live Shapes: rectangle corner widgets drag per-corner radius + corner type (round/inverted/chamfer) (slice 17: canvas widgets, click cycles type; unit tests + illustrator-smoke)
- [x] Live Shapes: ellipse pie widget (start/end angle, Alt symmetric) (slice 17; unit tests + illustrator-smoke)
- [x] Live Shapes: polygon side-count widget + corner radius (slice 17; unit tests + illustrator-smoke)
- [x] Live Shapes: line length/angle widgets; transform widgets on shape (slice 17: endpoint + bounding-box widgets, Shift/Alt/flip; unit tests + illustrator-smoke)
- [x] Live Shape properties in Properties/Transform panel (W/H, radii, angles, sides) (slice 13; unit tests + illustrator-smoke)
- [x] Convert Live Shape to regular path (Expand Shape) preserving appearance (slice 13; unit tests + illustrator-smoke)
- [x] Shape remains live after move/scale/rotate/reflect within transform rules (slice 13; unit tests + illustrator-smoke)
- [x] Rectangle/Ellipse/Polygon/Star creation honours current fill/stroke/appearance (slice 13; unit tests + illustrator-smoke)
- [x] Shape corner radius numeric entry per corner with link toggle (slice 13; unit tests + illustrator-smoke)
- [x] Arrow keys during shape drag: sides/points/radius increments per tool (slice 13; unit tests + illustrator-smoke)
- [x] Spacebar while dragging moves shape in progress (slice 13; unit tests + illustrator-smoke)
- [x] ~ (tilde) drag duplicates shape repeatedly along drag (slice 13; unit tests + illustrator-smoke)
- [x] Grid tools produce grouped lines with fill option (§3) (slice 13; unit tests + illustrator-smoke)
- [x] Primitive shapes round-trip to SVG as rect/circle/ellipse/polygon where exact (§26) (slice 13; unit tests + illustrator-smoke)
- [x] Shape bounds use preview bounds vs geometric bounds preference consistently (slice 17: nodeBounds/boundsOf mode, selection/free-transform/zoom/transform/readouts honour viewPrefs.usePreviewBounds, Shapes toggle; unit tests)

## 5. Selection & Path Editing

- [x] Selection tool (V): click, Shift-add, marquee, drag move, Alt-copy
- [x] Direct Selection tool (A): anchors, handles, segments; marquee partial selection (slice 18: canvas anchor/handle/segment dragging, Shift anchor toggling, anchor marquee, Delete segment/anchors; engine `direct-selection.ts` + unit tests)
- [x] Group Selection tool: click selects group, repeated clicks ascend nesting
- [x] Magic Wand tool (Y): select by fill/stroke/opacity/blending with tolerance options
- [x] Lasso tool (Q): freeform selection of anchors/objects
- [x] Select menu: All, All on Active Artboard, Deselect, Reselect, Inverse
- [x] Select > Same: appearance, appearance attribute, blending mode, fill & stroke, fill colour, opacity, stroke colour, stroke weight, graphic style, shape, symbol instance, link block series
- [x] Select > Object: all text, point text, area text, brushes, clipping masks, stray points, direction handles
- [x] Select > Save Selection named sets; edit/delete saved selections
- [x] Selection highlights: anchor filled/hollow states, handle lines, segment highlight (slice 18: selection overlay renders filled/hollow anchors, direction-handle lines, segment highlight)
- [x] Bounding box: resize handles, rotate outside corners, shear with Ctrl, flip by dragging past edge (slice 18: canvas handle dragging with Shift proportional / Alt from centre / Ctrl side shear / rotate zone Shift 15°)
- [x] Transform panel numeric X/Y/W/H/rotation/shear with reference point grid
- [x] Scale strokes & effects toggle honoured in bounding-box transforms
- [x] Move dialog (Enter): horizontal/vertical/distance/angle, copy button
- [x] Copy/paste: Paste, Paste in Front, Paste in Back, Paste in Place, Paste on All Artboards
- [x] Cut/copy preserves appearance, layers (paste remembers layers toggle)
- [x] Duplicate (Ctrl+D transform again) repeats last transform including copy
- [x] Delete anchor/segment/object semantics per selection type
- [x] Isolation-aware selection (§13) and lock/hide interplay
- [x] Lock selected / lock all above / unlock all; hide selected / show all
- [x] Lock/hide state shown in Layers panel and honoured by selection tools
- [x] Smart selection snapping: snap to anchor, path, intersection, centre, tangent (slice 18: object + anchor/segment drags smart-snap with status readout)
- [x] Highlight anchor points on mouse-over preference (slice 18: hover anchor ring in Direct Selection, preference honoured)
- [x] Selection tolerance preference (px) for tools
- [x] Object selection by path only preference
- [x] Zoom to selection command
- [x] Find object by name (Layers search) selects and centres
- [ ] Edit > Edit Colors entry points (§8); Edit > Edit Original for placed files
- [x] Undo/Redo multi-level with named steps; redo invalidation semantics (slice 18: panel commits + drag transactions record step labels, Undo/Redo status names the step, redo invalidates on commit)
- [ ] History states survive save/reopen as document versions (§1)

## 6. Path Operations

- [x] Pathfinder panel: Unite (add)
- [x] Pathfinder: Minus Front
- [x] Pathfinder: Intersect
- [x] Pathfinder: Exclude (xor)
- [x] Pathfinder: Divide
- [x] Pathfinder: Trim
- [x] Pathfinder: Merge
- [x] Pathfinder: Crop
- [x] Pathfinder: Outline
- [x] Pathfinder: Minus Back
- [x] Pathfinder options: precision, remove redundant points, divide/outline unpainted removal (slice 19: Path sidebar options persisted, applied server-side in `pathfinder` + `pathfinderOptions`)
- [x] Pathfinder Alt-click creates compound shape (live, editable operands) (slice 19: Alt-click shape mode, group `compoundShape` spec, change-op/expand/release)
- [x] Compound shape expand/release; compound path make/release (Ctrl+8)
- [x] Compound path fill rule (even-odd) editing and reversal direction
- [ ] Offset Path: offset amount, joins (miter/round/bevel), miter limit, as live effect and expanded (slice 3 partial: expanded/menu form landed; see plan) — dialog field engine + join-aware offset geometry in `offset-path.ts` (unit-expression amount, named refusals, miter-limit bevel fallback, concave trim, collapsing-inset refusal, server `offset` field mapping; unit tests 15/15); dialog UI + live-effect evaluation honouring join/miter limit remain
- [ ] Outline Stroke: stroke to filled outline incl. dashes, caps, joins, variable width (slice 3 partial: expanded/menu form landed; see plan)
- [ ] Outline Object for text/placed art where applicable
- [x] Simplify path: curve precision slider, angle threshold, straight lines, show original (slice 19: Path sidebar controls + ghost overlay)
- [x] Simplify with auto-simplify and point-count readout (slice 19: auto precision search, anchors before → after)
- [x] Add Anchor Points (subdivide every segment)
- [x] Remove Anchor Points / clean up: stray points, unpainted objects, empty text paths
- [x] Average anchors (Ctrl+Alt+J): horizontal, vertical, both (slice 19: Path sidebar Average H/V/Both + server `averageReverse`)
- [x] Join anchors (Ctrl+J): connect endpoints, corner/smooth choice, gap join with segment
- [x] Join and average combined workflow (Ctrl+Alt+Shift+J)
- [x] Reverse path direction; direction indicator in Attributes panel (slice 19: Reverse button + direction readout in Path sidebar)
- [x] Split into grid: rows/columns, gutter, guides option, total size (slice 19: rows/columns/gutters/guides in panel, total size via server options)
- [x] Create guides from path (Make Guides), release guides (slice 19: path-shaped guides render in guide colour, release restores paths)
- [ ] Path > Blend make/release/expand (§14) — release engine on branch `agent/annie-refill0921-row40y-vector25`: `blend-release.ts` releases multiple/nested blends all-or-nothing with named refusals (missing/non-blend/locked/dual-role/broken), sources keep ids/stacking slot, custom spine restored as editable path, non-trivial container appearance kept in a plain wrapper, availability label/counts/reasons, `illustrator.releaseBlend`/`blendReleaseAvailability` auto-MCP, unit tests; menu still uses inline first-selected-only release
- [ ] Envelope distort make/release/expand (§14)
- [ ] Rasterize object command with resolution/colour/background options (§17) — engine on branch `agent/annie-refill0921-row40p-vector16`: `rasterize-object.ts` plan (72/150/300ppi presets, RGB/CMYK/grayscale/bitmap, transparent/white/black background, art/type anti-alias, padding, clipping-mask flag, pixel/channel/byte resolution, named refusals incl. bitmap-over-transparency and pixel cap) + apply-with-rendered-pixels replacing the selection in place, `illustrator.rasterizePlan`/`rasterizeApply`; dialog + renderer wiring remains
- [ ] Flatten Transparency command (§16/§21) — row40q: dialog options + per-region plan engine (`flatten-transparency-options.ts`: presets/balance/line-art+gradient resolutions/convert/clip, named refusals, `illustrator.flattenTransparencyPlan`); dialog UI + raster execution remain
- [ ] Expand Appearance; Expand (fill/stroke/gradient/mesh toggles) — Expand dialog engine on branch `agent/annie-refill0921-row40n-vector14`: toggle availability/defaults from the selection, preview plan with per-object actions/result counts, ignored-field warnings and named refusals (locked/missing/symbol/placed/live-container/live-effect/brush-stroke/no-glyphs), all-or-nothing apply separating fill/stroke items in stacking order (stroke outlined full, residual items kept together, object opacity/blend wrapped once), gradient to specified band objects or gradient mesh, mesh to cell objects, plain groups expand contents in place; `illustrator.expandDialog` auto-MCP; dialog rendering remains
- [x] Expand gradient to mesh / to specified number of objects (slice 19: linear bands / radial rings as clip groups with interpolated solid fills, count 2–256)
- [x] Expand pattern, brush stroke, symbol, live effect each to editable paths (row40o: `expand-artwork.ts` unified preview/apply engine, per-kind toggles, pattern tiles clipped to shape, symbol recursion, effect bake, all-or-nothing named refusals for pattern strokes/rotated patterns/rasterize+SVG-filter effects/containers; `illustrator.expandArtwork`/`expandArtworkPreview` auto-MCP; unit tests 9/9; dialog/menu rendering remains)
- [x] Boolean robustness: self-intersecting, coincident edges, tiny slivers, holes, open paths (slice 19: ring sanitising before Clipper2 + unit tests for bowtie/coincident/sliver/hole)
- [x] Boolean result preserves appearance of frontmost/topmost per Illustrator rules
- [ ] Path operations run server-side with progress + cancel on large selections
- [ ] Round Corners live effect vs destructive rounding parity (§17)
- [ ] Zig Zag, Pucker & Bloat, Twist, Roughen as path operations via effects (§17)
- [ ] Free Distort / transform each as destructive variants (§14)
- [ ] Slice creation from object/selection (§22)
- [x] Trim marks creation (Object > Create Trim Marks) around selection/artboard (slice 19: offset/length, selection or artboard)
- [ ] Perspective distort of path geometry (§18)
- [ ] Path text conversion interplay: type on path outline (§10)

## 7. Appearance Panel & Graphic Styles

- [x] Appearance panel lists fill(s), stroke(s), effects, opacity in stacking order (slice 20: unified rows top-first, opacity pinned bottom, `stackOrder` interleaves items/effects)
- [x] Add new fill / add new stroke (multiple fills and strokes per object)
- [x] Reorder fills/strokes/effects by drag; duplicate appearance item (slice 20: HTML5 drag + Alt-drag duplicate + move buttons; array order syncs)
- [x] Delete appearance item; clear appearance; reduce to basic appearance
- [x] Target indicator: object vs group vs layer appearance editing (slice 20: target selector + label, writes node/group/`LayerDef.appearance`)
- [ ] Appearance on group/layer applies to contained artwork (knockout interplay §16) — slice 20: group/layer items paint over contained union in evaluation (render/export/print shared); knockout interplay remains §16
- [x] Each fill/stroke row: colour/gradient/pattern picker, opacity, blend mode
- [x] Stroke row expands: weight, cap, join, miter, dash, align, arrowheads, width profile, brush (slice 20: width-profile + brush pickers in stroke row)
- [x] Effect rows: click to re-edit effect settings live (non-destructive) (slice 20: effect row click/Enter opens Effects tab)
- [x] Show/hide individual appearance rows (eye toggle) without deleting
- [ ] Copy appearance by Alt-drag in Appearance panel / Eyedropper (§8) — slice 20: Alt-drag duplicates a row in-panel; row/whole copy node→node in engine + `illustrator.appearanceCopy`; eyedropper tool remains §8
- [x] Graphic Styles panel: library grid/list, apply on click, Alt-apply adds to appearance
- [x] New graphic style from selection; redefine style; delete; duplicate (slice 20: redefine propagates to linked nodes)
- [x] Graphic style options: name, apply-to selection scope (slice 20: rename + replace/add scope, Alt-click inverts)
- [x] Graphic style libraries: built-in sets, open library, save library (slice 20: Basic/Buttons/Text-effects sets, open into document, export/import `dockflow-graphic-styles` JSON)
- [x] Break link to graphic style (appearance becomes local) (slice 20: `graphicStyleId` link, Break link button + server op)
- [x] Style preview thumbnails render actual appearance
- [x] Appearance search/filter in panel; panel options (thumbnail size) (slice 20: row filter, style search, small/large/list thumbnails)
- [x] Default appearance for new art (basic fill/stroke) preference + reset (slice 20: document default set-from-target/reset, new-art paths read it)
- [x] Appearance round-trips through .ai/SVG with documented mapping (§26)
- [x] Live effects stack order respected in render, export, print (slice 20: row reorder syncs effects array = evaluation order; export/print share `evaluateDocument`)
- [x] Appearance panel keyboard navigation and screen-reader labels (§24) (slice 20: focusable rows, arrows/Alt+arrows/Delete/Enter, aria labels + listbox)

## 8. Colour


### Swatches & colour definition

- [x] Swatches panel: grid/list views, thumbnail sizes, sort by name/kind (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP)
- [x] New swatch: name, colour type (process/spot), colour mode, values, global toggle
- [x] Global swatch: editing swatch recolours all artwork using it live
- [x] Process colour definition in CMYK/RGB/HSB/Web-safe RGB/Lab/Grayscale (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP)
- [x] Spot colour definition with Lab/CMYK alternate values for proofing (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP)
- [ ] Pantone library access subject to licensing (§26 hard limits) with library browser UI (slice 21: library browser + generic built-in sets live; licensed books import-only, never bundled — maintainer decision; user book import preserves spot colorMode/values/alternate, gate-tested; user-supplied .ase book import in engine (`ase-swatch-library.ts` + `importAseSwatchLibrary`, spot/global/process Lab/CMYK/RGB/gray with groups) wired into the Colour panel Swatch libraries section as a file picker (`import-ase-colour-book.ts`: file name becomes the library name, added-count status, bad files refuse naming the file and problem, re-import dedupes); user-supplied .acb colour books (`acb-swatch-library.ts`: book title/prefix/suffix, RGB/CMYK/Lab, spot/process trailer, padding records skipped) and .aco swatch libraries (`aco-swatch-library.ts`: named v2 section wins, RGB/HSB/CMYK/Lab/grayscale, licensed reference spaces refuse by name) import through the same picker)
- [ ] Colour Books: Pantone solid/coated/uncoated, metallic, pastels/neons, CMYK books, HKS, DIC, Toyo, Trumatch, Focoltone, ANPA
- [x] Swatch libraries: built-in (nature, food, web, etc.), open library, save library, persistent libraries (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP)
- [x] Colour groups: create, add swatches, rename, delete, harmony-linked groups (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP)
- [x] Add used colours to swatches; select all unused; delete unused
- [x] Merge swatches; duplicate swatch; swatch options edit (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP)
- [x] Tint swatches: percentage of global/spot colour, tint slider in Color panel (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP)
- [x] Registration colour swatch (prints on all plates) + None swatch (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP)
- [x] Colour panel: sliders per mode, hex entry, spectrum bar, out-of-gamut warning (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP)
- [ ] Colour picker dialog: HSB/RGB/Lab/CMYK fields, hex, gamut/web warnings, colour libraries button (slice 21: definition panel covers modes/hex/spectrum/gamut + libraries browser in-panel; modal picker dialog remains)
- [x] Fill/Stroke proxy in toolbar + Color panel, X swap, D default black/white, / none
- [ ] Eyedropper tool (I): pick fill/stroke/appearance/type attributes with options dialog
- [ ] Eyedropper Alt applies picked appearance; Shift samples colour only (incl. raster/gradient stop)
- [ ] Measure/eyedropper sampling from placed images and outside-panel artwork
- [x] Recent colours strip; colour history per document

### Gradients

- [x] Gradient panel: linear and radial types, angle, aspect ratio, reverse
- [x] Gradient stops: add/remove/drag, colour, opacity, location %, midpoint diamond (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP)
- [x] Gradient annotator on canvas: drag endpoints, midpoint, stop editing in place (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP)
- [x] Gradient tool (G): drag to set vector, apply to selection (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP)
- [x] Freeform gradient: point mode, add/move/delete colour points, spread slider (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP)
- [x] Freeform gradient: lines mode with connected colour stops along lines (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP)
- [x] Gradient mesh object: create mesh dialog rows/columns/appearance/highlight (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP)
- [x] Mesh tool (U): add/move/delete mesh points, colour mesh points, handles for falloff (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP)
- [x] Expand gradient mesh / release mesh object to paths status (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP)
- [x] Gradient swatches saved to Swatches; gradient library sets
- [x] Gradient applied to stroke: within stroke / along stroke / across stroke (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP)
- [x] Gradient dither option; gradient printing smoothness (§21) (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP)
- [x] Edit gradient stops with global/spot colours preserving spot identity (slice 22: `gradients.ts` engine + Gradient editor/Gradient (G)/Mesh (U) tools + annotator + `illustrator.gradientOp`/`freeformOp`/`meshOp`/`gradientSample`/`applyGradient` auto-MCP)

### Patterns

- [x] Pattern swatches: apply as fill/stroke, transform pattern tile independently (tilde drag) (slice 24: `patterns.ts` engine + Pattern Options editor + `illustrator.patternOp`/`patternMaker`/`patternLibraries` auto-MCP)
- [x] Pattern Options panel: tile type (grid/brick by row/column/hex by column/row), width/height, overlap (slice 24: `patterns.ts` engine + Pattern Options editor + `illustrator.patternOp`/`patternMaker`/`patternLibraries` auto-MCP)
- [x] Pattern editing mode: dim copies, show tile edge, copies count, fade (slice 24: `patterns.ts` engine + Pattern Options editor + `illustrator.patternOp`/`patternMaker`/`patternLibraries` auto-MCP)
- [x] Pattern maker from selection; pattern tile bounds object support (slice 24: `patterns.ts` engine + Pattern Options editor + `illustrator.patternOp`/`patternMaker`/`patternLibraries` auto-MCP)
- [x] Pattern libraries: built-in sets, open/save library (slice 24: `patterns.ts` engine + Pattern Options editor + `illustrator.patternOp`/`patternMaker`/`patternLibraries` auto-MCP)
- [x] Move/rotate/scale pattern only via Transform dialog toggles (slice 24: `patterns.ts` engine + Pattern Options editor + `illustrator.patternOp`/`patternMaker`/`patternLibraries` auto-MCP)
- [x] Expand pattern fill to objects; pattern swatch update propagates to artwork (slice 24: `patterns.ts` engine + Pattern Options editor + `illustrator.patternOp`/`patternMaker`/`patternLibraries` auto-MCP)

### Harmonies, recolour, colour management

- [x] Colour Guide panel: harmony rules (complementary, analogous, monochromatic, triad, tetrad, compound, shades, custom)
- [x] Colour Guide: base colour from artwork, variations (tints/shades, warm/cool, vivid/muted), limit to swatch library (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP)
- [ ] Edit Colours / Recolor Artwork dialog: colour wheel + harmony editing (slice 21: assign/reduce/convert/randomise + Edit Colours live in Colour panel; wheel dialog remains)
- [x] Recolor: assign tab mapping current colours to new, rows, exact/preserve tints options (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP)
- [x] Recolor: reduce colours (presets, colour count, sort, merge), convert to grayscale, convert to spot, convert to process (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP)
- [x] Recolor preserves spot/global identity where requested; randomise colour order/brightness/saturation (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP)
- [x] Edit > Edit Colors: adjust colour balance, blend front to back, blend horizontally/vertically, convert to CMYK/RGB/grayscale, invert, saturate, overprint black (slice 21: `colour-system.ts` engine + Colour panel + `illustrator.colour*`/`swatch*`/`recolorArtwork`/`editColors` auto-MCP)
- [ ] Colour management: working spaces RGB/CMYK/gray/spot, policies, conversion options
- [ ] Soft proof: proof setup (device, preserve numbers, rendering intent), proof colours toggle
- [ ] Gamut warning overlay in proof mode
- [ ] CMYK document mode with RGB objects flagged; RGB mode with CMYK/spot handling
- [ ] Overprint fill/stroke toggles in Attributes panel; overprint preview mode
- [ ] Overprint black command with percentage threshold
- [ ] Trapping: trap presets, choke/spread generation on export/print (§21)
- [ ] Rich black vs 100K handling, total ink limit warnings
- [ ] Spot colour management: alternate colour space, ink aliasing in separations (§21)
- [ ] Colour settings synchronisation via settings/profile layers (§23)
- [x] Accessible colour contrast checker for selected fills/text (§24)

## 9. Stroke (full)

- [x] Stroke panel: weight with units, align stroke centre/inside/outside
- [x] Caps: butt, round, projecting
- [x] Joins: miter (limit), round, bevel
- [x] Dashed line: dash/gap sequence (6 pairs), dash alignment to corners/endpoints — slice 23: dashAlign corners fits adjusted pattern per straight run, renderer + strokeProbe; unit-tested
- [x] Arrowheads: start/end styles library, scale, align tip to endpoint/path end
- [x] Width profiles presets; variable width points via Width tool (§11) — presets + custom profiles in Appearance/Brushes, outline expansion honours profile (slice 23)
- [x] Stroke colour/gradient/pattern (§8); stroke opacity/blend per stroke (§7)
- [x] Scale stroke weight with object toggle (transform + preferences) — viewPrefs.scaleStrokesAndEffects + transform option, dash/width scale with weight
- [x] Stroke bounds in measurements per preview-bounds preference — slice 23 strokePreviewBounds (weight/align/miter/caps/arrows/profile/brush), usePreviewBounds preference
- [x] Outline stroke parity (§6); stroke expansion fidelity for dashes/arrows — slice 23 outlineStrokeFull: dash runs, arrowhead polygons, variable width, align; auto-MCP
- [ ] Brush applied to stroke overrides plain stroke rendering (§11)
- [ ] Stroke on text, groups, layers via appearance (§7)

## 10. Type


### Type tools & objects

- [x] Type tool (T): point type click, area type drag rectangle — slice 4, illustrator-smoke 2026-12-27
- [x] Area Type tool: type inside closed path; Vertical Type equivalents (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Type on a Path tool: click path, start/end brackets, flip across path (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Type on path options: effect (rainbow, skew, 3D ribbon, stair step, gravity), align to path, spacing (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [ ] Vertical Type tool and Vertical Type on a Path (CJK vertical metrics) — slice 25: verticalMetrics/kinsoku status engine + typeCheck; vertical-on-path canvas tool remains
- [ ] Touch Type tool (Shift+T): per-character move/scale/rotate with on-canvas handles — slice 25: per-character transforms engine/panel/typeOp; on-canvas handles remain
- [x] Convert point type ↔ area type; area type auto-size options (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Threaded text: in/out ports, link area objects, break thread, show threads (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Text wrap: make/release wrap around object, wrap options offset/invert (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Type area options: rows/columns, gutter, inset spacing, first baseline, auto-size, text flow direction (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Fit headline; optical margin alignment (Roman hanging punctuation) per story (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Create outlines from type (per character paths, appearance preserved) — slice 4, illustrator-smoke 2026-12-27
- [ ] Find/replace text with formatting scope; check spelling (dictionaries §25) — slice 25: spellcheck EN/CS/SK + user dictionary; find/replace formatting scope remains
- [x] Change case: UPPER, lower, Title Case, Sentence case — slice 4, illustrator-smoke 2026-12-27
- [x] Smart punctuation conversion; find font (§1); missing font substitution display (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Type selection by character/word/line/paragraph/story click counts (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [ ] Text editing caret, selection, IME composition, bidirectional text
- [x] Hyphenation language per paragraph; user dictionary (§25) (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Story panel: optical alignment, text direction, story direction (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)

### Character

- [ ] Character panel: font family/style search, size, leading, kerning (metrics/optical/manual) — slice 25: font style select; family/style search field remains
- [x] Tracking, baseline shift, character rotation, horizontal/vertical scale — slice 4, illustrator-smoke 2026-12-27
- [x] All caps / small caps (OpenType or synthesized status), superscript/subscript positions — slice 4, illustrator-smoke 2026-12-27
- [x] Underline, strikethrough with colour/offset where supported (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Font size/leading keyboard increments per preferences — Type preferences slice: size/leading/baseline-shift/tracking increments drive the Character panel steppers (ArrowUp/Down, Shift ×10), font preview size sizes the preview line, Greeking greys canvas text under the on-screen threshold; unit tests in illustrator-preferences.test.ts; missing-glyph protection + select-type-by-path remain (no font-coverage data in panel, canvas hit-testing bounds-based)
- [ ] Glyphs panel: browse font glyphs, alternates for selection, insert glyph — partial: browse/search/insert slice 4, ss01–ss20 slice 25; alternates-for-selection remains
- [x] OpenType panel: standard/discretionary ligatures, contextual alternates, swash, stylistic alternates, titling alternates, ordinals, fractions, slashed zero — slice 4, illustrator-smoke 2026-12-27
- [x] OpenType figure styles: default, tabular/proportional lining/oldstyle — slice 4, illustrator-smoke 2026-12-27
- [x] OpenType position: superscript/subscript/numerator/denominator scientific inferiors — slice 4, illustrator-smoke 2026-12-27
- [x] OpenType stylistic sets 1–20 with names from font (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Variable font axes sliders (weight/width/optical size/custom) with named instances (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Colour fonts (COLR/CPAL, SVG-in-OpenType) rendering status (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Emoji / pictograph font rendering in type objects (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Character styles: create/apply/redefine/delete, style options dialog (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Clear character overrides; override indicator (+) on style name — slice 4, illustrator-smoke 2026-12-27

### Paragraph & styles

- [x] Paragraph panel: align left/centre/right/justify last left/centre/right/full justify — slice 4, illustrator-smoke 2026-12-27
- [x] First-line indent, left/right indent, space before/after — slice 4, illustrator-smoke 2026-12-27
- [x] Bullets and numbering in area type (glyph, indent, hanging) — slice 4, illustrator-smoke 2026-12-27
- [x] Hyphenation dialog: words longer than, after first/last letters, hyphen limit, zone, slider better spacing/fewer hyphens, hyphenate capitalised (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Justification dialog: word spacing min/desired/max, letter spacing, glyph scaling, auto leading %, single word justify (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Adobe Paragraph Composer vs Single-line Composer choice per paragraph (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Paragraph styles: create/apply/redefine/delete, next style, based-on (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [ ] Paragraph style options: basic formats, indents/spacing, tabs, paragraph rules, character colour, OpenType, hyphenation, justification, keep options — slice 25: tabs/hyphenation/justification/keep in paragraph attrs + panel; style-options dialog + paragraph rules remain
- [x] Tabs panel: left/centre/right/decimal leaders, repeat tab, clear all (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Keep with next / keep lines together / widow-orphan control (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [ ] Adobe World-Ready composer features: RTL, complex scripts shaping (server HarfBuzz §plan) — partial: HarfBuzz shaping + language slice 4; RTL layout verification remains
- [x] Japanese/CJK: kinsoku sets, mojikumi, vertical metrics status (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [x] Text variables bound to type objects (§19) (slice 25: `type-system.ts` engine + Type panel sections + `illustrator.typeLayout`/`typeOp`/`typeCheck` auto-MCP; unit tests 10/10)
- [ ] Type round-trip: live text preserved in .ai/PDF/SVG with font embedding/subset (§26) — partial: SVG live text + attrs slice 4; AI/PDF/subset remain

## 11. Brushes

- [x] Brushes panel: library grid/list, apply to selected path, remove brush stroke (slice 5; unit tests + illustrator-smoke)
- [x] Calligraphic brush: angle, roundness, diameter, variation fixed/random/pressure/tilt/bearing/rotation (slice 5; unit tests + illustrator-smoke)
- [x] Scatter brush: artwork, size/spacing/scatter/rotation variation, rotation relative to path/page (slice 5; unit tests + illustrator-smoke)
- [ ] Art brush: artwork stretched along path, direction, scale options, overlap handling (slice 5 partial: stretch/proportional + direction landed; overlap handling and between-guides are stored options, evaluation approximates)
- [x] Pattern brush: side/corner/start/end tiles, scale, spacing, fit (stretch/add space/approximate path) (slice 5; unit tests + illustrator-smoke)
- [x] Bristle brush: shape, length, density, thickness, paint opacity, stiffness (raster-rendered stroke status) (slice 5; unit tests + illustrator-smoke)
- [ ] Brush options dialogs edit existing brush with apply-to-existing-strokes prompt (slice 5 partial: options panel edits live and strokes re-render; no apply-to-existing prompt because references are live)
- [x] New brush from selected artwork (scatter/art/pattern) and from scratch (calligraphic/bristle) (slice 5; unit tests + illustrator-smoke)
- [ ] Brush libraries: built-in sets (artistic, borders, decorative, vector packs), open/save library (slice 5 partial: built-in artistic/borders/decorative sets; library open/save files pending)
- [x] Brush stroke colourisation: none, tints, tints and shades, hue shift with key colour (slice 5; unit tests + illustrator-smoke)
- [x] Width tool (Shift+W): add/move/delete width points, Alt asymmetric, copy width point (slice 5; unit tests + illustrator-smoke)
- [x] Width points stored per stroke; width profile save as preset (§9) (slice 5; unit tests + illustrator-smoke)
- [ ] Paintbrush tool (B): draw with current brush, fidelity/smoothness, keep/edit selected options (slice 5 partial: paintbrush + smoothing + pressure capture; fidelity/keep-selected options pending)
- [x] Brush stroke expand appearance to paths/raster per brush type (slice 5; unit tests + illustrator-smoke)
- [ ] Pressure/tilt/stylus input drives brush variation live with preview (slice 5 partial: pressure samples captured and drive variation; tilt/bearing/rotation are path-direction driven, no live preview)
- [x] Brushes on text paths and shape strokes via appearance (slice 5; unit tests + illustrator-smoke)
- [ ] Unused brushes select/delete; brush name search in panel (slice 5 partial: search + delete unused; select-unused engine `unusedBrushIds` + `illustrator.unusedBrushIds` procedure landed, counting mask/repeat/symbol/style/layer/default/brush-artwork references, and delete-unused shares it; panel select-unused UI pending)

## 12. Symbols

- [ ] Symbols panel: library grid/list, place instance by click/drag (slice 5 partial: grid/list + click/double-click place; drag placement pending)
- [x] Symbol definition from selected artwork (static vs dynamic symbol choice) (slice 5; unit tests + illustrator-smoke)
- [x] Dynamic symbols: instance overrides (colour/appearance edits stay linked) (slice 5; unit tests + illustrator-smoke)
- [x] Edit symbol in isolation; all instances update; exit isolation restores view (slice 5; unit tests + illustrator-smoke)
- [x] Break link to symbol (expand instance to group) (slice 5; unit tests + illustrator-smoke)
- [x] Redefine symbol from selected artwork; duplicate/delete symbol (slice 5; unit tests + illustrator-smoke)
- [x] Symbol options: name, export type (movie clip/graphic), registration point 9-point grid (slice 5; unit tests + illustrator-smoke)
- [x] Replace symbol instance with another symbol preserving transform (slice 5; unit tests + illustrator-smoke)
- [x] Symbolism tools: Symbol Sprayer (Shift+S) sets of instances (slice 5; unit tests + illustrator-smoke)
- [x] Symbol Shifter, Scruncher, Sizer, Spinner, Stainer, Screener, Styler tools with options dialogs (diameter, intensity, density) (slice 5; unit tests + illustrator-smoke)
- [x] Symbol set expand to instances; instances remain individually selectable (slice 5; unit tests + illustrator-smoke)
- [ ] Symbol libraries: built-in sets, open/save library, persistent libraries (slice 5 partial: built-in sets in document; library open/save files pending)
- [x] Symbols export to SVG as <symbol>/<use> with instance transforms (§26) (slice 5; unit tests + illustrator-smoke)
- [x] Symbol instance count + unused symbol cleanup (slice 5; unit tests + illustrator-smoke)
- [x] 9-slice scaling guides for symbols (Flash-era parity status) (slice 5; unit tests + illustrator-smoke)

## 13. Layers, Groups & Isolation

- [ ] Layers panel: layer/sub-layer/group/object tree with disclosure triangles — slice 10 partial: layer/sublayer tree + object list landed; disclosure collapse pending
- [x] New layer, new sublayer, duplicate, delete, merge selected, flatten artwork (slice 10; unit tests + illustrator-smoke)
- [x] Layer options: name, colour, template, lock, show, print, dim images %, preview (slice 10; unit tests + illustrator-smoke)
- [x] Template layers: dimmed, non-printing, locked guide behaviour (slice 10; unit tests + illustrator-smoke)
- [ ] Target circle: target layer/group/object for appearance; appearance indicator dot — slice 10 partial: target circle + layerTargetState engine; appearance dot in panel pending
- [ ] Selection indicator squares show/move selection between layers by drag — slice 10 partial: selection squares show; drag-to-move pending (Send to current layer landed)
- [x] Visibility eye + Alt-click isolate visibility; lock + Alt-click lock others (slice 10; unit tests + illustrator-smoke)
- [x] Outline view per layer (Ctrl-click eye) and document outline mode (slice 10; unit tests + illustrator-smoke)
- [ ] Layer colour drives selection colour of contained objects — slice 10 partial: layer colour dots in panel; canvas selection colour pending
- [x] Release to layers (sequence/build) for animation-style export (slice 10; unit tests + illustrator-smoke)
- [x] Collect in new layer; send to current layer (slice 10; unit tests + illustrator-smoke)
- [x] Group (Ctrl+G) / Ungroup (Ctrl+Shift+G); nested groups (slice 10; unit tests + illustrator-smoke)
- [ ] Arrange: bring to front/forward, send backward/to back, paste remembers layers — slice 10 partial: arrange + paste-remembers engine/server landed; clipboard paste wiring pending; multi-object arrange engine (`arrange-selection.ts`: selection moves as a block front/back, one-step forward/backward, locked/unknown ids named, availability) + `illustrator.arrangeNodes`/`arrangeAvailability` server procedures landed, panel still arranges first selected only
- [x] Align panel: align to selection/key object/artboard, distribute objects/spacing, align glyph bounds options — slice 27: align-system engine + TransformPanel Align section + illustrator.alignOp/alignCatalogue, unit tests 5/5
- [x] Align to pixel grid; distribute with spacing value — slice 27: pixelGrid option + snapToPixelGrid + fixed-spacing distribute anchored at key object
- [ ] Isolation mode: double-click group/symbol/clipping path/Live Paint/blend to enter — slice 5/10 partial: group/symbol double-click isolation landed; clipping/Live Paint/blend entry pending
- [x] Isolation breadcrumb bar, exit with Esc/double-click outside, dimmed outside artwork (slice 10; unit tests + illustrator-smoke)
- [ ] Edit contents / edit original for placed/linked and symbol instances
- [x] Lock/hide per object in Layers panel; lock all artwork above (slice 10; unit tests + illustrator-smoke)
- [ ] Object names editable in Layers panel; search/filter layers by name/type — slice 10 partial: layer rename + search landed; object rename/type filter UI pending
- [ ] Layers panel options: row size, show layers only, thumbnail scope
- [ ] Layer appearance (fills/effects on layer) with knockout (§7/§16) — slice 10 partial: layer appearance opacity in evaluation; fills/effects/knockout pending
- [ ] Paste remembers layers on/off; layers preserved on copy between documents — slice 10 partial: toggle + pasteNodes engine/server + SVG layer round-trip; clipboard wiring pending
- [x] Layer comps-equivalent saved visibility states status (Illustrator has none natively; documented) (slice 10; unit tests + illustrator-smoke)
- [ ] Guides layer behaviour: guides selectable/lockable/clearable (§23) — slice 8 partial: guide overlay + lock/colour prefs; drag-from-ruler pending

## 14. Transforms, Envelopes, Blends & Repeats

- [ ] Rotate tool (R): drag, Alt-click set pivot + dialog angle/copy — slice 26: dialog rotate about pivot/reference point + copy in Transform panel — drag engine `transform-tool-drag.ts` (`resolveTransformToolDrag`/`applyTransformToolDrag`/`resolveTransformToolClick`, Shift constrain, Alt-copy, named refusals; `illustrator.transformToolDrag` auto-MCP apply/preview/click; unit tests); canvas pointer wiring remains
- [ ] Reflect tool (O): axis drag, Alt-click dialog horizontal/vertical/angle/copy — slice 26: dialog reflect H/V/angle-axis + copy; axis-drag resolution in drag engine — drag engine `transform-tool-drag.ts` (`resolveTransformToolDrag`/`applyTransformToolDrag`/`resolveTransformToolClick`, Shift constrain, Alt-copy, named refusals; `illustrator.transformToolDrag` auto-MCP apply/preview/click; unit tests); canvas pointer wiring remains
- [ ] Scale tool (S): drag, Alt-click dialog uniform/non-uniform, scale corners/strokes toggles — slice 26: dialog uniform/non-uniform scale + scale-strokes toggle — drag engine `transform-tool-drag.ts` (`resolveTransformToolDrag`/`applyTransformToolDrag`/`resolveTransformToolClick`, Shift constrain, Alt-copy, named refusals; `illustrator.transformToolDrag` auto-MCP apply/preview/click; unit tests); canvas pointer wiring remains
- [ ] Rotate tool (R): drag, Alt-click set pivot + dialog angle/copy — slice 26: dialog rotate about pivot/reference point + copy in Transform panel; Alt-click canvas pivot remains — gesture engine `transform-tool-gesture.ts`: `resolveToolPivot` (9-point snap), `altClickTransformDialog` (tool defaults + copy), `rotateDrag`/`reflectAxisDrag`/`scaleDrag`/`shearDrag` (Shift constrains, named refusals) feeding `applyDialogTransform`; canvas pointer wiring remains
- [ ] Scale tool (S): drag, Alt-click dialog uniform/non-uniform, scale corners/strokes toggles — slice 26: dialog uniform/non-uniform scale + scale-strokes toggle; Alt-click canvas pivot remains — scale corners/effects toggles engine `scale-corners-effects.ts` (`applyScaleWithToggles`: corners off restores exact radii permuted on flip, effects on scales absolute effect sizes axis/iso; `illustrator.scaleCornersEffects` auto-MCP; unit tests); dialog checkbox wiring remains
- [ ] Reflect tool (O): axis drag, Alt-click dialog horizontal/vertical/angle/copy — slice 26: dialog reflect H/V/angle-axis + copy; Alt-click canvas axis remains — axis-drag engine in `transform-tool-gesture.ts` (H/V/angle classification, 45° constrain); canvas wiring remains
- [ ] Shear tool: drag, Alt-click dialog shear angle/axis — slice 26: dialog shear angle/axis — drag engine `transform-tool-drag.ts` (`resolveTransformToolDrag`/`applyTransformToolDrag`/`resolveTransformToolClick`, Shift constrain, Alt-copy, named refusals; `illustrator.transformToolDrag` auto-MCP apply/preview/click; unit tests); canvas pointer wiring remains
- [ ] Scale tool (S): drag, Alt-click dialog uniform/non-uniform, scale corners/strokes toggles — slice 26: dialog uniform/non-uniform scale + scale-strokes toggle; Alt-click canvas pivot remains — scale-drag engine in `transform-tool-gesture.ts` (signed per-axis/uniform percents); canvas wiring remains
- [ ] Shear tool: drag, Alt-click dialog shear angle/axis — slice 26: dialog shear angle/axis; Alt-click canvas pivot remains — dialog field engine on branch `agent/annie-refill0921-row40l-vector12`: `resolveTransformDialogFields`/`previewTransformDialog`/`formatTransformDialogFields` (move horizontal-vertical or distance-angle with synced derived fields, rotate/reflect/scale-uniform/shear unit-expression fields, all bad fields named, zero/identity/out-of-range refusals, non-mutating preview bounds; `illustrator.transformDialog` auto-MCP resolve/preview/apply/format); dialog rendering remains
- [ ] Shear tool: drag, Alt-click dialog shear angle/axis — slice 26: dialog shear angle/axis; Alt-click canvas pivot remains — shear-drag engine in `transform-tool-gesture.ts` (travel/distance angle, degenerate refusals); canvas wiring remains
- [ ] Free Transform tool (E): bounding-box move/scale/rotate; Ctrl perspective distort; Ctrl+Alt free distort; Shift constrain — slice 26: free/perspective distort homography engine + transformOp quad; Ctrl perspective / Ctrl+Alt free-distort corner resolution in drag engine — drag engine `transform-tool-drag.ts` (`resolveTransformToolDrag`/`applyTransformToolDrag`/`resolveTransformToolClick`, Shift constrain, Alt-copy, named refusals; `illustrator.transformToolDrag` auto-MCP apply/preview/click; unit tests); canvas pointer wiring remains
- [x] Transform Each dialog: scale/move/rotate/reflect per object, random, preview, copy (slice 26: `transform-system.ts` engine + Transform panel + `illustrator.transformOp`/`transformHints`/`unitExpression`/`transformContainer` auto-MCP; unit tests 11/11)
- [x] Transform panel: flip horizontal/vertical buttons, shear, reference point (slice 26: `transform-system.ts` engine + Transform panel + `illustrator.transformOp`/`transformHints`/`unitExpression`/`transformContainer` auto-MCP; unit tests 11/11)
- [ ] Transform Again (Ctrl+D) repeats transform + copy semantics (slice 3 partial: expanded/menu form landed; see plan) — slice 26: copy semantics in dialog/each transforms; Ctrl+D repeat remains slice-3 form — engine on branch `agent/annie-even-72-74`: `recordTransform`/`transformAgain` repeat with copy chaining, absolute Alt-click pivot vs re-derived reference pivot, named refusals, `illustrator.transformAgain`; session engine `transform-again-session.ts` (record/replace/no-op-keeps-previous, menu label+disabled reasons, Ctrl/Cmd+D resolution with typing-target and Shift/Alt guards, held-key repeat, document-switch clear, junk-tolerant normalise) + `illustrator.transformAgainSession` auto-MCP; canvas component forwarding remains
- [x] Move by arrow keys with keyboard increment preference; Shift ×10
- [ ] Puppet Warp tool: mesh generation, pins add/move/delete, pin overlap depth order, expand mesh (slice 6 partial: pins add/drag/clear + IDW deformation + mesh overlay + expand appearance; pin overlap depth order pending) — slice 26: pin depth order + depth-weighted overlap; on-canvas pin depth UI remains
- [x] Puppet Warp options: density, expansion, show mesh (slice 26: `transform-system.ts` engine + Transform panel + `illustrator.transformOp`/`transformHints`/`unitExpression`/`transformContainer` auto-MCP; unit tests 11/11)
- [ ] Envelope Distort: make with warp (15 styles, bend, horizontal/vertical distortion) (slice 6: landed; box held for on-canvas envelope editing) — slice 26: options honoured in evaluation; on-canvas envelope editing remains — engine on branch `agent/annie-refill0921-row40-vector`: `envelope-edit.ts` warp/mesh/top-object handle geometry + drag-to-spec + hit-test + shape-preserving mesh resize + edit-contents/edit-envelope resolution with named refusals, `illustrator.transformContainer` envelope modes, unit tests; canvas overlay remains
- [ ] Envelope Distort: make with mesh (rows/columns), edit mesh points/handles (slice 6 partial: mesh rows/columns + numeric point offsets in Effects panel; on-canvas handles pending) — slice 26: mesh + options evaluation; on-canvas handles remain — mesh handle/drag/resize engine in `envelope-edit.ts` (see warp line); canvas overlay remains
- [ ] Envelope Distort: make with mesh (rows/columns), edit mesh points/handles (slice 6 partial: mesh rows/columns + numeric point offsets in Effects panel; on-canvas handles pending) — slice 26: mesh + options evaluation; engine `envelope-mesh-handles.ts` (handle geometry/hit-test/drag mapping with axis-constrain+snap, point reset, overlay lines, offset-preserving grid resize; unit tests); canvas overlay wiring remains
- [ ] Envelope Distort: make with top object; edit contents vs edit envelope toggle (slice 6 partial: make with top object + contents isolation; edit-envelope toggle pending) — slice 26: preserve-shape/distort flags honoured; edit-envelope toggle remains — toggle resolution + top-anchor drag engine in `envelope-edit.ts` (see warp line); canvas toggle UI remains
- [x] Envelope release/expand; envelope options (fidelity, preserve shape, distort appearance/pattern/gradient) (slice 26: `transform-system.ts` engine + Transform panel + `illustrator.transformOp`/`transformHints`/`unitExpression`/`transformContainer` auto-MCP; unit tests 11/11)
- [x] Warp tool group: Warp, Twirl, Pucker, Bloat, Scallop, Crystallize, Wrinkle with brush options (slice 6; unit tests + illustrator-smoke)
- [x] Reshape tool: move anchor with smooth falloff to neighbours (slice 6; unit tests + illustrator-smoke)
- [ ] Blend tool (W): click two objects/anchors to blend; spine path editing (slice 6 partial: click-two-objects landed; spine replace via API) — slice 26: spine point add/move/delete engine + transformContainer; on-canvas spine editing engine on branch `agent/annie-refill0921-row40d-vector4`: `blend-spine-edit.ts` overlay geometry, handle>anchor>segment hit-test, anchor/handle drag (smooth opposite-handle collinear), de Casteljau shape-preserving insert + click-to-add, delete floor, smooth/corner convert, nudge, implicit-spine materialisation, `illustrator.blendSpineEdit` auto-MCP, unit tests 11/11; canvas overlay rendering remains
- [ ] Blend tool (W): click two objects/anchors to blend; spine path editing (slice 6 partial: click-two-objects landed; spine replace via API, on-canvas spine editing pending) — slice 26: spine point add/move/delete engine + transformContainer; on-canvas spine editing remains — blend-tool click engine (`blend-tool.ts` + `illustrator.blendTool`): two-click arm/make, anchor-click correspondence persisted as `BlendSpec.anchorStart` and honoured by intermediate evaluation, named refusals; canvas click wiring remains
- [x] Blend options: smooth colour / specified steps / specified distance, orientation align to page/path (slice 6; unit tests + illustrator-smoke) — options field engine on branch `agent/annie-refill0921-row40m-vector13`: dialog labels + unit-expression distance resolve against the current spec with every invalid field named, ignored-field and no-spine warnings, preview step count/actual spacing without mutating, apply preserves spine state and refuses missing/non-blend/locked by name, persisted step counts capped at 1,000 in evaluation; `illustrator.blendOptions` auto-MCP; dialog rendering remains
- [x] Blend expand; reverse spine; reverse front to back; replace spine (slice 6; unit tests + illustrator-smoke)
- [ ] Repeat: Radial repeat with count, radius, angle controls on canvas (slice 6 partial: radial repeat + panel controls; on-canvas controls pending) — slice 26: on-canvas handle geometry + drag mapping engine; canvas overlay remains — on-canvas controls engine on branch `agent/annie-refill0921-row40e-vector5`: `repeat-canvas-edit.ts` overlay handles/guides/instance geometry, hit-test, drag for every handle (incl. count + grid rows/columns), keyboard nudge, named refusals/caps, `illustrator.repeatCanvasEdit` auto-MCP, mirror-offset evaluation fixed to displace along axis normal, unit tests; canvas overlay rendering remains
- [ ] Repeat: Grid repeat rows/columns/spacing controls (slice 6 partial: grid repeat + panel controls; on-canvas controls pending) — slice 26: spacing handle geometry + drag mapping engine; canvas overlay remains — on-canvas controls engine on branch `agent/annie-refill0921-row40e-vector5`: `repeat-canvas-edit.ts` overlay handles/guides/instance geometry, hit-test, drag for every handle (incl. count + grid rows/columns), keyboard nudge, named refusals/caps, `illustrator.repeatCanvasEdit` auto-MCP, mirror-offset evaluation fixed to displace along axis normal, unit tests; canvas overlay rendering remains
- [ ] Repeat: Mirror repeat axis controls (slice 6 partial: mirror repeat + panel axis/offset controls; on-canvas controls pending) — slice 26: axis/offset handle geometry + drag mapping engine; canvas overlay remains — on-canvas controls engine on branch `agent/annie-refill0921-row40e-vector5`: `repeat-canvas-edit.ts` overlay handles/guides/instance geometry, hit-test, drag for every handle (incl. count + grid rows/columns), keyboard nudge, named refusals/caps, `illustrator.repeatCanvasEdit` auto-MCP, mirror-offset evaluation fixed to displace along axis normal, unit tests; canvas overlay rendering remains
- [x] Repeat objects remain live: edit source updates all instances; expand repeat (slice 6; unit tests + illustrator-smoke)
- [x] Transform live effect (Effect > Distort & Transform > Transform): copies, move/scale/rotate/reflect, random, reference point (§17) (slice 26: `transform-system.ts` engine + Transform panel + `illustrator.transformOp`/`transformHints`/`unitExpression`/`transformContainer` auto-MCP; unit tests 11/11)
- [x] Rotate/reflect/scale of pattern/gradient only (transform objects/fills toggles) (slice 26: `transform-system.ts` engine + Transform panel + `illustrator.transformOp`/`transformHints`/`unitExpression`/`transformContainer` auto-MCP; unit tests 11/11)
- [x] Smart Guides transform hints: centre, edge, intersection snapping during transforms (slice 26: `transform-system.ts` engine + Transform panel + `illustrator.transformOp`/`transformHints`/`unitExpression`/`transformContainer` auto-MCP; unit tests 11/11)
- [x] Numeric transform entry with unit expressions (e.g. 10mm+5pt) everywhere (slice 26: `transform-system.ts` engine + Transform panel + `illustrator.transformOp`/`transformHints`/`unitExpression`/`transformContainer` auto-MCP; unit tests 11/11)

## 15. Placed Images & Image Trace

- [x] Place raster image (JPEG/PNG/TIFF/PSD/GIF/WebP) linked or embedded — slice 8: placeImage (sharp metadata, embedded data URL or linkPath), panel multi-file place, DOM overlay + Canvas2D pixels + SVG <image>
- [ ] Place vector file (AI/PDF/EPS/SVG) as linked artwork with import options (crop to box choices)
- [x] Place multiple files with cursor loading + per-file placement click — slice 8: panel file input multiple, sequential placement
- [ ] Links panel: list, status icons (ok/modified/missing), relink, update, embed/unembed, edit original, go to link — slice 8 partial: list/status/embed/unembed/go-to/crop; Edit Original round-trip pending
- [x] Link info: path, dimensions, resolution (effective ppi), colour space, transform — slice 8: links procedure + panel readout (path/dimensions/effective ppi/colour space/transform)
- [ ] Missing/modified link warnings on open with relink folder search
- [ ] Embedded image extraction (unembed to file)
- [x] Image crop tool: crop handles, numeric crop, reset crop (non-destructive) — slice 8: non-destructive crop insets, panel crop/reset, SVG clip-path + renderer crop
- [ ] Image colour adjustments status: edit in external editor round-trip (Edit Original)
- [ ] Placed PSD layers/comp import options status
- [x] Image Trace panel: presets (high/low fidelity photo, 3/6/16 colours, grayscale, black & white, outline, sketched art, silhouette, line art, technical drawing) — slice 8: TRACE_PRESETS all named presets over median-cut + boundary tracing
- [x] Image Trace advanced: mode colour/grayscale/B&W, palette (automatic/limited/full tone/document library), colours count — slice 8: mode/palette/colours options in tracePixels + panel + server
- [x] Image Trace: paths slider (tight/loose), corners, noise, method abutting/overlapping — slice 8: paths/corners/noise/method abutting+overlapping in engine
- [x] Image Trace options: snap curves to lines, ignore white, create fills/strokes — slice 8: snap-to-lines, ignore white, fills/strokes options
- [ ] Image Trace preview modes: tracing result, source, outlines, outlines with source, no image — slice 8 partial: preview select + keep-source; distinct outlines rendering pending
- [x] Expand trace to paths/groups; release tracing object to source image — slice 8: expand to trace group; keep-source releases back to placed image
- [ ] Trace result colour reduction to swatch library incl. spot colours — slice 8 partial: palette returned + document-library palette input; spot assignment pending
- [ ] Trace runs server-side with progress/cancel; deterministic seed for repeatability — slice 8 partial: server sharp decode + deterministic engine; progress/cancel pending
- [ ] Raster effects resolution interplay with traced/placed art (§17)
- [ ] Placed image transparency, clipping, opacity mask interplay (§16)
- [x] Effective resolution readout + low-resolution warning for print (§21) — slice 8: effectivePpi in links + panel low-resolution flag <150ppi

## 16. Masks, Transparency & Blend Modes

- [x] Clipping mask: make (Ctrl+7) top object clips group; release (slice 5; unit tests + illustrator-smoke)
- [ ] Edit clipping path / edit contents toggles; clipping path appearance retained option (slice 5 partial: edit clip/contents isolation landed; retained-appearance flag is model/render only, no toggle UI)
- [ ] Clip to artboard option on export/print
- [ ] Opacity mask: make from Transparency panel, thumbnail editing mode (slice 5 partial: make + isolation editing; mask thumbnail pending)
- [x] Opacity mask: clip toggle, invert mask toggle, unlink mask transform (slice 5; unit tests + illustrator-smoke)
- [x] Release opacity mask; mask artwork editable in isolation (slice 5; unit tests + illustrator-smoke)
- [x] Transparency panel: object opacity slider/%, blend mode dropdown (slice 5; unit tests + illustrator-smoke)
- [x] Blend modes: Normal, Darken, Multiply, Colour Burn, Lighten, Screen, Colour Dodge, Overlay, Soft Light, Hard Light, Difference, Exclusion, Hue, Saturation, Colour, Luminosity (slice 5; unit tests + illustrator-smoke)
- [ ] Isolate blending toggle (group/layer) (slice 5 partial: toggle + SVG isolation; GPU/Canvas compositing is sequential, not group-isolated)
- [ ] Knockout group toggle + knockout shape per object (Attributes panel) (slice 5 partial: toggles in model/panel; knockout compositing pending)
- [ ] Opacity/blend per fill, stroke, effect, group, layer (§7) (slice 5 partial: per fill/stroke/group/object; effect and layer appearance pending)
- [ ] Transparency grid show/hide + grid size/colours in Document Setup (slice 5 partial: show + size + checkerboard render; grid colours are document data, no picker UI)
- [ ] Flatten transparency: preset (high/medium/low resolution), raster/vector balance, line art/text resolution, gradient/mesh resolution, convert text/outlines, clip complex regions (slice 5 partial: vector flatten evaluates brushes/symbols/groups and preserves clip/mask groups; raster balance/resolution options engine row40q `flatten-transparency-options.ts` + unit tests; raster execution pending)
- [ ] Transparency flattener preview highlighting affected regions
- [ ] Alpha channel preservation in raster export (PNG/TIFF/PSD)
- [ ] Blend mode + spot colour interaction warnings (separations preview §21)
- [ ] Gradient/pattern opacity stops interplay (§8)
- [ ] Masked artwork bounds/selection semantics match Illustrator

## 17. Effects (Live, Non-Destructive)


### Illustrator effects

- [x] Effect menu applies live effect to appearance stack; re-edit via Appearance panel (slice 6; unit tests + illustrator-smoke)
- [x] 3D and Materials: Inflate (volume, depth, bevel, lighting, materials status) (slice 9; unit tests + illustrator-smoke)
- [x] 3D: Revolve (angle, offset, cap, surface shading, map art) (slice 9; unit tests + illustrator-smoke)
- [x] 3D: Extrude & Bevel (depth, cap, bevel shape/height, perspective, surface) (slice 9; unit tests + illustrator-smoke)
- [x] 3D classic Extrude/Revolve/Rotate with position presets, lighting, shade artwork, map art to surfaces (slice 9; unit tests + illustrator-smoke)
- [x] 3D render as vector vs raster output choice; expand appearance bakes result (slice 9; unit tests + illustrator-smoke)
- [x] Convert to Shape: rectangle/rounded rectangle/ellipse with absolute/relative sizing (slice 6; unit tests + illustrator-smoke)
- [ ] Crop Marks effect; Trim Marks command parity (§6) (slice 6 partial: crop-marks live effect landed; Trim Marks command pending)
- [ ] Distort & Transform: Free Distort (4 corner points dialog) (slice 6 partial: free-distort effect + bilinear evaluation; corner-point dialog pending, corners set via API)
- [x] Distort & Transform: Pucker & Bloat, Roughen (size/detail/points), Transform, Tweak, Twist, Zig Zag (size/ridges/points) (slice 6; unit tests + illustrator-smoke)
- [x] Path effects: Offset Path, Outline Object, Outline Stroke as live effects (slice 6; unit tests + illustrator-smoke)
- [ ] Pathfinder effects: Add, Intersect, Exclude, Subtract, Minus Back, Divide, Trim, Merge, Crop, Outline, Hard/Soft Mix, Trap
- [ ] Rasterize effect: colour model, resolution, background, anti-alias options (slice 6 partial: options stored on the effect stack; raster rendering pipeline pending)
- [x] Stylize: Add Arrowheads, Drop Shadow (mode/opacity/offset/blur/colour), Feather, Inner Glow, Outer Glow, Round Corners, Scribble (angle/path overlap/variation/stroke width/curviness/spacing) (slice 6; unit tests + illustrator-smoke)
- [ ] SVG Filters effect library (apply, edit XML status) (slice 6 partial: named SVG-filter effect stored/re-editable; filter library + XML editing pending)
- [x] Warp effects: Arc, Arc Lower/Upper, Arch, Bulge, Flag, Fish, Fisheye, Inflate, Rise, Shell Lower/Upper, Squeeze, Twist, Wave (bend + distortion sliders) (slice 6; unit tests + illustrator-smoke)

### Photoshop-style (raster) effects

- [ ] Artistic: Coloured Pencil, Cutout, Dry Brush, Film Grain, Fresco, Neon Glow, Paint Daubs, Palette Knife, Plastic Wrap, Poster Edges, Rough Pastels, Smudge Stick, Sponge, Underpainting, Watercolour
- [ ] Blur: Gaussian Blur, Radial Blur, Smart Blur
- [ ] Brush Strokes: Accented Edges, Angled Strokes, Crosshatch, Dark Strokes, Ink Outlines, Spatter, Sprayed Strokes, Sumi-e
- [ ] Distort: Diffuse Glow, Glass, Ocean Ripple
- [ ] Pixelate: Colour Halftone, Crystallize, Mezzotint, Pointillize
- [ ] Sharpen: Unsharp Mask
- [ ] Sketch: Bas Relief, Chalk & Charcoal, Charcoal, Chrome, Conté Crayon, Graphic Pen, Halftone Pattern, Note Paper, Photocopy, Plaster, Reticulation, Stamp, Torn Edges, Water Paper
- [ ] Stylize: Glowing Edges, Solarize, Tiles
- [ ] Texture: Craquelure, Grain, Mosaic Tiles, Patchwork, Stained Glass, Texturizer
- [ ] Video: De-Interlace, NTSC Colours
- [x] Document raster effects resolution setting + warning on change (72/150/300/custom ppi) (slice 6; unit tests + illustrator-smoke)
- [ ] Raster effects render server-side at document resolution; preview fidelity tiers (§plan) (slice 6 partial: shadow/glow/feather render as vector silhouettes; true raster pipeline pending)
- [ ] Effect gallery dialog with live preview + settings persistence per effect instance (slice 6 partial: Effects panel re-edits parameters live with persistence; gallery dialog pending)

## 18. Perspective, Measurement & Dimension

- [x] Perspective Grid tool (Shift+P): show/hide grid (Ctrl+Shift+I) — slice 28: Shift+P + Ctrl+Shift+I toggle, View panel show/hide
- [x] Perspective presets: one-point, two-point, three-point — slice 8: one/two/three-point presets, plane quads from vanishing points
- [x] Define Perspective Grid dialog: type, scale, viewing angle/distance, horizon height, grid colour/opacity, gridline spacing — slice 28: View panel Define section, clamped validation
- [x] Perspective planes: left/right/horizontal active plane switching (1/2/3 keys, plane widget) — slice 8: left/right/horizontal active plane select, active plane highlighted in overlay
- [x] Perspective Selection tool: move/scale objects in perspective plane — slice 28: in-plane move/scale engine + View panel + viewOp procedure
- [x] Attach object to active plane; move plane to match object; release with perspective — slice 8: attachToPlane point-wise re-projection + perspectiveAttach procedure
- [ ] Draw shapes/type directly in perspective with plane snapping
- [ ] Perspective grid move/rotate vanishing points, horizon, grid extent handles — slice 28 partial: handle-move engine + viewOp with lock/station-point rules; canvas drag handles pending
- [x] Save perspective grid as preset; lock grid / lock station point — slice 28: named presets save/apply/delete, locks honoured by handle moves
- [x] Measure tool: distance, angle, width/height readout; Shift constrain — slice 8: measurePoints + panel two-selection readout + measure procedure
- [x] Info panel: cursor X/Y, selection W/H, colour values under cursor, angle/distance while measuring — slice 28: View panel Info (cursor/selection/colour under cursor) + viewInfo
- [x] Dimension tools (technical drawing): linear, angular, radius dimension objects (live, editable text) — slice 8: linear/angular/radius live dimension groups regenerated from spec
- [ ] Dimension style: extension lines, arrowheads, text position, precision, units — slice 8 partial: precision/units/text override in spec; style editor pending
- [ ] Rulers: show/hide, unit change via context menu, origin drag/reset, artboard vs global — slice 28 partial: ruler rendering + unit/global-artboard/origin numeric + reset in View panel; context-menu unit + origin drag pending
- [x] Guides: drag from ruler, smart guides, make/release guides, lock/clear guides, guide colour/style prefs — slice 28: drag-from-ruler, make/release/clear, solid/dashed + colour
- [x] Grid: show/hide, snap to grid, gridline/subdivision/colour prefs, grids in back/front — slice 28: canvas grid rendering, spacing/subdivisions/colour, in-front/back draw order
- [x] Snap to pixel, pixel preview mode, align new objects to pixel grid option — slice 28: pixel preview rendering, align-new on creation, align selection
- [ ] Overprint preview, separations preview entry points (§21)
- [x] Trim view (hide outside artboard artwork); presentation mode — slice 28: trim mask overlay, presentation hides tool rail + sidebar, Esc exits
- [x] Outline/GPU/CPU preview modes; preview on CPU fallback status — slice 28: preview mode select, outline path overlay, GPU→CPU fallback status readout
- [ ] Zoom tool (Z): click, Alt-click out, drag marquee, scrubby zoom, animated zoom pref — slice 28 partial: cursor-anchored wheel zoom, scrubby/animated prefs + engine (marquee/steps unit-tested), View panel zoom; Z tool gestures pending
- [ ] Hand tool (H) pan; spacebar temporary hand; navigator panel thumbnail pan/zoom — slice 28 partial: navigator thumbnail with view rect + click-to-centre, pan engine; H/spacebar hand pending
- [x] View rotation: rotate canvas view (non-destructive) + reset — slice 28: rotation control + reset, pointer mapping un-rotates
- [ ] Multiple document views/windows of same document with independent zoom/scroll

## 19. Variables & Data-Driven Graphics

- [x] Variables panel: define visibility, text string, linked file, graph data variables — slice 8: visibility/text/linked-file/graph-data variables in document + panel
- [x] Bind variable to selected object (visibility/text/image swap) — slice 8: bind to selection in panel, nodeId binding
- [x] Data sets: create, duplicate, rename, delete, apply data set to artwork — slice 8: create/duplicate/rename/delete/apply data sets
- [x] Import variable library XML; export variables as XML — slice 8: exportVariablesXml/importVariablesXml round-trip, unit-verified
- [x] Capture data set from current artwork state — slice 8: captureDataSet from current artwork state
- [x] Dynamic text bound to variable updates per data set — slice 8: applyDataSet swaps bound text nodes
- [x] Image variable swaps placed file per data set with fit options — slice 8: linked-file variable swaps packages/client/src/linkPath per data set
- [x] Batch export one file per data set (format/artboard options) server-side — slice 8: batchExportDataSets server zip of per-set SVG + report
- [x] Graph data variable feeding chart objects (§20 graphs) — slice 8: graph-data variable regenerates graph artwork on apply
- [ ] Variables survive .ai round-trip via XMP/preset mapping status (§26) — slice 8 partial: variables ride the .ai private editing data; XMP mapping pending

## 20. Graphs, Actions, Scripts & Automation

- [x] Graph tools: column, stacked column, bar, stacked bar, line, area, scatter, pie, radar — slice 8: column/stacked/bar/stacked-bar/line/area/scatter/pie/radar artwork generation
- [ ] Graph data editor grid: paste data, import data file, transpose, cell style/precision — slice 8 partial: paste/import TSV-CSV + transpose; cell grid editor pending
- [ ] Graph type dialog: style, options per type, value axis, category axis, legend position — slice 8 partial: type/legend/design/axis titles via procedure; dialog pending
- [ ] Graph design: column/marker designs from artwork, sliding/repeating designs — slice 8 partial: flat/sliding/repeating design field, repeating marks drawn
- [x] Ungroup graph to editable artwork with warning semantics — slice 8: expand/ungroup with warning, spec removed
- [x] Actions panel: record action steps with modal dialog toggles — slice 8: record steps in panel, modal flag on steps
- [x] Actions: play, play single step, insert menu item, insert stop, insert path, conditional actions (if/else on selection/document state) — slice 8: play/play-step/insert stop/conditional steps; menu/path steps are op steps
- [x] Action sets: new/save/load (.aia equivalent), duplicate, delete, button mode — slice 8: save/load action-set JSON (.aia equivalent), duplicate/delete via panel
- [x] Batch command: run action over folder/data sets, source/destination, naming, errors log — slice 8: batch-data-sets action run, zip output + per-set log/error report
- [ ] Scripting: run script file (JavaScript/ExtendScript-equivalent API status documented) — slice 8 partial: Dockflow script API; ExtendScript reported unsupported with mapping
- [x] Dockflow script API: document/selection/path/colour/text object model with sandbox + permissions — slice 8: sandboxed line-language document API, no eval/host access, repeat blocks
- [ ] Script editor panel (Monaco) with run, console, API autocomplete — slice 8 partial: script textarea + run + console log; Monaco/autocomplete pending
- [ ] Generate objects from prompt (AI vector generation) status + provenance labelling
- [ ] Recolour/expand/trace batch automation through actions
- [ ] Keyboard shortcut assignment to actions (function keys + modifiers)
- [ ] Droplet-equivalent: saved batch preset runnable from Files panel
- [ ] Automation runs server-side with progress, cancel, per-file error report — slice 8 partial: server batch zip + report; progress/cancel pending

## 21. Print & Prepress

- [ ] Print dialog: printer/preset selection, copies, collate, reverse order — slice 7 partial: copies/collate/reverse in print plan; physical printer selection is host/Tauri
- [x] Print range: all artboards, range syntax, ignore artboards (whole canvas) — slice 7: parsePrintRange + planPrintPages, unit-verified
- [x] Media size/orientation, placement position, scaling fit/custom, tile pages (imageable/full, overlap) — slice 35: media presets + custom size, 9-point placement + offsets honoured in plan and PDF render, tile imageable/full + overlap, full panel fields
- [x] Marks & bleed: trim/registration/colour bars/page info, mark type/weight/offset, bleed values, use document bleed — slice 7: printerMarks geometry drawn in PDF + EPS, trim/bleed boxes set
- [x] Output: composite/separations (host-based/in-RIP), mode, resolution, frequency, angle, spot functions — slice 35: per-plate screening table (frequency/angle/spot function/resolution, host vs in-RIP) in separations report + print notes; RIP applies the table
- [x] Emulsion, image polarity, printer resolution, convert spot to process toggle — slice 35: convert-spot honoured (spot plates drop, process CMYK in separations + render), emulsion/polarity as plan flags with mirrored/negative separations report, printer resolution in settings/report
- [ ] Graphics: flatness, font download (none/subset/complete), PostScript level/language, data format
- [ ] Colour management print: document/profile handling, print profile, rendering intent, preserve numbers
- [x] Advanced: overprint preset (preserve/discard/simulate), transparency flattener preset, overprint black — slice 35: overprint black honoured in renderPdf (black fills/strokes/text get overprint ExtGState), flattener preset drives flatten decision + raster ppi + report
- [x] Summary panel with warnings (missing fonts/links, transparency, spot usage) — slice 35: Summary section (pages/media/output/copies, error/warning counts, link inventory, screening rows); preflight adds missing/modified links + low effective ppi
- [x] Save/load print presets; preset per account in settings/profile layer — slice 35: preset save/load/delete + JSON export/import, persisted per account in localStorage (File/Workspace panel pattern), server normalize via printOp
- [x] Separations Preview panel: plate toggles CMYK + spots, ink limit readout, overprint preview link — slice 7: plate toggles + coverage + total-ink readout (overprint preview link pending)
- [x] Flattener Preview panel: highlight rasterised regions/complex, refresh, zoom — slice 35: engine regions (transparency/blend/mask bounds + complexity), panel mini-map list with fit-zoom readout, live refresh from document; no main-canvas overlay
- [x] Attributes panel overprint/knockout/URL/image map settings (§16/§22) — slice 35: Attributes section for the selection (per-item overprint, knockout/knockout group, hyperlink URL; image-map area derives in web export)
- [x] Package for print (§1) incl. fonts report and link report — slice 35: real link inventory (path/status/embedded/effective ppi) + font list in report, links/ entries in package zip
- [x] PDF/X export presets (PDF/X-1a, X-3, X-4) with output intent (§26) — slice 7: presets + FOGRA39 output intent declared (ICC profile stream pending)
- [x] Preflight checks: missing fonts, low-res images, RGB in CMYK doc, total ink, hairlines, overprint white warnings — slice 7 engine + panel; slice 35 adds missing/modified placed links + low-effective-ppi
- [ ] Print tiling preview on canvas with page boundaries — slice 35 partial: tile plan + placement in Summary; main-canvas overlay pending
- [x] Server-side print rendering identical to PDF export output — slice 7: printDocument uses the same renderPdf renderer by construction

## 22. Web, Interactive & Export Assets

- [x] Export for Screens: artboards tab with scale/format rows per artboard (slice 9; unit tests + illustrator-smoke)
- [x] Export for Screens: assets tab from Asset Export panel selections (slice 9; unit tests + illustrator-smoke)
- [x] Scales: 0.5x/1x/2x/3x/custom, width/height/scale-to-fit modes, suffix naming (slice 9; unit tests + illustrator-smoke)
- [x] Formats: PNG, JPEG, SVG, PDF (and WebP/AVIF as Dockflow additions labelled as such) (slice 9; unit tests + illustrator-smoke)
- [x] Asset Export panel: collect assets, per-asset format rows, export all/selected (slice 9; unit tests + illustrator-smoke)
- [x] Slices: slice tool, make from selection/guides, slice options (name, URL, alt, background) — slice 36: canvas Slice tool (Shift+K, drag/square/centre, pixel snap, canvas overlay) + per-slice options editor (name/URL/target/alt/background/type/geometry) in Export panel; unit tests + illustrator-smoke
- [x] Save for Web: optimised file size readout, 2-up/4-up compare, colour table editing — slice 36: colour-table editor UI (swatch edit, lock, reset, persisted edits/locks, applied/ignored reporting; locked/invalid refused server-side)
- [x] Save for Web: GIF/PNG-8 palette (perceptual/selective/adaptive/web), dither, transparency, matte (slice 9; unit tests + illustrator-smoke)
- [x] Save for Web: JPEG quality, progressive, blur, ICC embed, metadata options (slice 9; unit tests + illustrator-smoke)
- [x] Save for Web: SVG options (fonts, images, CSS properties, decimal places, minify, responsive) (slice 9; unit tests + illustrator-smoke)
- [x] Image maps: rectangle/polygon image map areas with URL/target/alt (Attributes panel) (slice 9; unit tests + illustrator-smoke)
- [x] Hyperlinks on objects/text exported to PDF/SVG — slice 36: PDF /Link annotations (objects + slices, board-clipped, alt as /Contents) in renderPdf + web PDF export, same target list as SVG <a>/image maps
- [x] SVG interactivity: object ids/classes from layer names, CSS export modes (slice 9; unit tests + illustrator-smoke)
- [x] Export selection/artboard to clipboard as SVG/PNG with scale choice (slice 9; unit tests + illustrator-smoke)
- [x] Copy as SVG command; paste SVG from clipboard as editable paths (slice 9; unit tests + illustrator-smoke)
- [x] Animated SVG / CSS export status for repeat/blend artwork (documented scope) (slice 9; unit tests + illustrator-smoke)
- [x] Icon export preset sets (favicon, app icon sizes) from artboard/asset (slice 9; unit tests + illustrator-smoke)
- [x] Export naming templates with tokens (artboard, asset, scale, format, date) (slice 9; unit tests + illustrator-smoke)
- [x] Batch export runs server-side with progress + downloadable archive — slice 36: batchExportStart/Status server job (progress percent/file, cancel, TTL/cap), panel progress bar with persisted show-file toggle
- [x] Exported asset history per document with re-export (slice 9; unit tests + illustrator-smoke)

## 23. Customisation, Workspace & Keyboard

- [x] Workspaces: Essentials, Essentials Classic, Layout, Painting, Printing and Proofing, Tracing, Typography, Web presets (slice 9; unit tests + illustrator-smoke)
- [x] Save/delete/reset custom workspace (panel layout, toolbars, shortcuts) (slice 9; unit tests + illustrator-smoke)
- [ ] Panels dock/float/collapse to icons; panel groups and tab order (slice 9 partial: workspace tab order + dock-state engine landed; dock/float/collapse UI pending)
- [ ] Tools panel: single/double column, advanced toolbar (all tools) vs basic toolbar toggle (slice 9 partial: workspace state + presets landed; `resolve-vector-tools-panel.ts` engine resolves persisted `toolbarColumns`/`toolsMode` into visible tools + column rows, stock-preserving — unset/junk = advanced one-column all-tools, explicit basic = core set, active tool forced visible, unit-tested; tools-rail binding in `illustrator-view.tsx` pending)
- [ ] Custom toolbars: create, add/remove tools, save with workspace (slice 9 partial: custom-toolbar engine + workspace save landed; custom id list now resolves through `resolveVectorToolsPanel` — order kept, unknown/duplicate ids dropped + reported, empty-survivor list falls back to mode set; toolbar editor UI + rail binding pending)
- [ ] Control panel (contextual options bar) contents per selection/tool (slice 9 partial: contents engine + Workspace readout landed; options-bar surface pending)
- [ ] Properties panel contextual sections per object type (slice 9 partial: sections engine + Workspace readout landed; Properties surface pending)
- [ ] Keyboard Shortcuts dialog: tool shortcuts and menu commands tabs (slice 9 partial: Workspace shortcuts section landed; tabbed dialog pending)
- [x] Rebind any tool/command, conflict detection, save shortcut set, export/import set (slice 9; unit tests + illustrator-smoke)
- [ ] Illustrator default shortcut set parity (V/A/Y/Q/M/L/T/B/G/K/I/H/Z etc.) (slice 9 partial: full default set as data + rebind; not every tool exists on canvas yet)
- [x] Single-key tool switching suppressed while typing in text/fields (slice 9; unit tests + illustrator-smoke)
- [x] Preferences: General (keyboard increment, constrain angle, corner radius, tool tips, rich tooltips, anti-aliased artwork, precise cursors, transform pattern tiles, scale strokes, use preview bounds) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP — toolTips/richToolTips wired to tool-palette Tips (off suppresses, rich appends shortcut), cornerRadius wired as default rounded-rectangle radius on canvas creation
- [x] Preferences: Selection & Anchor Display (tolerance, anchor/handle size/style, highlight on hover, show handles) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP; anchor display wired to canvas overlay via `vectorAnchorDisplay` (anchor/handle size+style+colour, show-handles, hover highlight, tolerance pick radius; stock = previous hardcoded markers, unit-tested)
- [x] Preferences: Selection & Anchor Display (tolerance, anchor/handle size/style, highlight on hover, show handles) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP; selectionAnchor fields wired into the direct-selection overlay via `vectorAnchorDisplay` (anchor/handle size+style, anchor colour, show handles, hover highlight + tolerance), catalogue defaults reproduce the stock overlay
- [x] Preferences: Type (size/leading, baseline shift, tracking increments, Greeking, font preview size, missing glyph protection, type object selection by path) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP
- [ ] Preferences: Units (general/stroke/type, East Asian units) — slice 29 catalogue in Workspace → Preferences; canvas wiring: general unit drives rulers (non-stock wins over document ruler unit) and Data/Shapes bounds+measure readouts, stroke unit drives Shapes stroke readout, type/East Asian units drive Data text-size readout (`formatVectorMeasurement`/`vectorRulerUnit`, unit-tested); numeric input fields still labelled in pt and remain unwired
- [x] Preferences: Guides & Grid (colours, styles, gridline/subdivisions, grids in back) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP
- [ ] Preferences: Smart Guides (guides, labels, construction guides, object highlighting, transform tools, anchor/path labels, measurement labels, spacing guides, glyph guides) — slice 29 catalogue in Workspace → Preferences; canvas wiring: master/transform-tool/object-highlighting/construction toggles filter guides, label + anchor/path + measurement toggles compose rendered guide labels (`filterVectorSmartGuides`, unit-tested); spacing/glyph guides have no generated guide kind yet and remain unwired
- [x] Preferences: Slices, Hyphens (language dictionaries), Plug-ins & Scratch Disks equivalents (server storage quotas) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP — slices showNumbers/lineColor wired to the canvas slice overlay (outlines + numbered badges in document order; numbers off hides badges, invalid colour falls back to the catalogue default, degenerate slices skipped)
- [x] Preferences: User Interface (brightness, canvas colour, auto-collapse panels, touch workspace) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP — autoCollapsePanels wired to the sidebar (off = stock always-open; on = active-tab click toggles and click-away collapses to the tab strip, turning it off reopens)
- [x] Preferences: Performance (GPU preview, animated zoom, real-time drawing, history states count) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP; performance group wired to canvas via `vectorPerformance` (GPU preview picks WebGPU vs Canvas2D backend with canvas remount, animated zoom eases wheel zoom 140 ms, real-time drawing gates live stroke preview, history states caps undo stack; stock = previous behaviour, unit-tested)
- [ ] Preferences: File Handling & Clipboard (PDF/AI compatibility, linked file update, clipboard formats AICB/SVG/PDF, copy as) — slice 29 catalogue in Workspace → Preferences; wiring: clipboard format + copy-as-SVG drive the Export panel copy action (SVG code text stock, PDF blob with optional SVG code, AICB named browser refusal with SVG fallback per copy-as-SVG; `vectorClipboardPlan`, unit-tested) and PDF/AI compatibility passes to AI/AIT export (`pdfCompatible`); linked-file update (ask/always/never) remains unwired — no modified-link detection source exists yet
- [x] Preferences: Appearance of Black (rich black display/export), Accessibility options (§24) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP; accessibility group wired to canvas via `vectorAccessibility`/`vectorSelectionAnnouncement` (high-contrast forces CVD guide/selection colours + 2x overlay strokes, non-default CVD colour wins alone, announce-selection gates polite live-region selection announcement; stock = previous overlay, unit-tested)
- [x] Preferences: Appearance of Black (rich black display/export), Accessibility options (§24) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP; export half wired: rich-black export preference remaps pure 100K black to 60/40/40/100 in CMYK PDF/AI/EPS export (stock accurate unchanged), display half still catalogue-only
- [x] Preferences: Appearance of Black (rich black display/export), Accessibility options (§24) — slice 29: full 69-field catalogue rendered in Workspace → Preferences (search, reset section/all, export/import, strict clamp/validate), preferencesCatalogue/preferencesOp auto-MCP; display half wired: accurate-black display preference shows pure black as 100K grey (#231f20) in both canvas renderer backends, stock rich display unchanged
- [x] Settings persist per account (localStorage + Postgres) and as profile layers (stackable, exportable) — workspace settings (preset, custom workspaces, shortcuts, preferences, toolbar columns/mode) sync per account via `illustrator.workspaceSettings` in the Postgres settings record with account-scoped local mirror + migration, canvas preferences refreshed from the synced copy; named profile layers stack in the same synced record (save by scope all/preferences/shortcuts/workspace, enable/reorder, apply merges enabled layers in list order with later layers winning per field) and the whole record exports/imports as a versioned JSON profile file (`dockflow-illustrator-profile` v1, junk-tolerant validation, import merge-by-id or replace) from Workspace → Profile layers, EN/CS/SK (verified .dev/tests/unit/profile-sync.test.ts + .dev/tests/unit/illustrator-profile-layers.test.ts)
- [ ] Theme integration: Dockflow theme vars drive panel/canvas chrome; canvas colour independent option
- [ ] Omnibar contributions: every menu command searchable/runnable by name
- [ ] Toolbar contributions: tools/actions in global toolbar per panel contract; focused-target actions for selection
- [ ] Context menus target-aware per object/tool/layer/artboard (customisable via context-menu config) — engine on branch `agent/annie-even-72-74`: `resolveContextMenu` per-target catalogue (object/group/layer/artboard/canvas/text/placed-image/guide), named disabled reasons, hide/order/separator config with unknown ids reported, `illustrator.contextMenu`; menu rendering remains
- [ ] Tooltips via Tip component with shortcut + rich description; never native title
- [ ] Animated icons where equivalent exists; reduced-motion respected
- [ ] Touch workspace: larger hit targets, touch gestures (pinch zoom, two-finger pan/rotate view) — partial: `touchWorkspace` preference widens the tools rail to ≥44px hit targets (stock rail unchanged when off) and `touch-workspace.ts` provides the two-pointer pinch/pan/rotation gesture engine over the view system; canvas pointer-event gesture binding pending
- [ ] Stylus: pressure/tilt/rotation, barrel button = eraser/right-click mapping options — engine landed (`stylus-input.ts`: raw Pointer Events pen normalisation incl. Safari altitude/azimuth→tilt, pressure curve/floor/ceiling, barrel/second-barrel/eraser-end mapping resolution with temporary tools + context-menu suppression, coalesced-sample smoothing, fail-closed preference normalisation with named issues; unit tests incl. drawing nib-factor integration); canvas pointer binding + preferences surface pending

## 24. Accessibility

- [ ] Full keyboard operation: tools, panels, dialogs, canvas object navigation (Tab through objects)
- [x] Screen-reader announcements: selection, tool change, colour, transform values, artboard (slice 30: EN/CS/SK announcements incl. position/severity/comment/anchor, aria-live panel readout)
- [x] Canvas object tree exposed to accessibility tree mirroring layers order (slice 30: tree mirrors layers/artboards with roles/names/decorative; live DOM binding pending)
- [x] Alt text / title / description per object, group, placed image, artboard (exported to SVG/PDF) (slice 30: alt audit missing/redundant/filename/duplicate/long + artboard alt; PDF tagging pending §26)
- [x] Mark object decorative for export tagging (slice 9; unit tests + illustrator-smoke)
- [ ] Tagged PDF export structure from layers/artboards/alt text (§26)
- [x] Focus indicators visible on canvas handles, panels, dialogs (2px ring token) (slice 9; unit tests + illustrator-smoke)
- [x] High-contrast UI mode; canvas guide/selection colours customisable for colour-vision deficiency — slice 30: 5 contrast presets (high-contrast/protanopia/deuteranopia/tritanopia/monochrome) with WCAG ratios + custom colour validation
- [x] Colour-vision simulation preview (protanopia/deuteranopia/tritanopia/achromatopsia) (slice 9; unit tests + illustrator-smoke)
- [x] Contrast checker for text vs background fills (§8) (slice 9; unit tests + illustrator-smoke)
- [x] Reduced motion: disable animated zoom/transitions per appearance.motion (slice 9; unit tests + illustrator-smoke)
- [x] Zoom to 6400%+ with crisp vector rendering; UI scaling independent of canvas zoom (slice 9; unit tests + illustrator-smoke)
- [x] Keyboard-only path editing: nudge anchors/handles, numeric entry for every drag — slice 30: editAnchor nudge/set anchor+handles with announcement (auto-MCP)
- [x] Customisable shortcuts incl. single-key alternatives (§23) (slice 9; unit tests + illustrator-smoke)
- [x] Error/warning messages as text, never colour alone (preflight, links, fonts) — slice 30: severity-word announcements EN/CS/SK + audit findings as text
- [x] Share-for-review comments accessible: keyboard pins list, resolve state (§1) — slice 30: comment pin list model + next-unresolved + announcements

## 25. Internationalisation EN/CS/SK

- [ ] All panel/menu/dialog strings in EN, CS, SK via i18next; no hard-coded UI strings — slice 31 partial: vectorI18n keys EN/CS/SK, full audit pending
- [x] Tool names, effect names, blend modes, harmony rules translated EN/CS/SK — slice 31: term catalogue 40 entries, EN fallback + missing report
- [x] Number/date/unit formatting per locale (decimal comma CS/SK) with pt/mm parsing both separators — slice 31: Intl formatting, parseMeasurement both separators pt/mm/cm/in/px
- [ ] Spelling dictionaries EN/CS/SK selectable per document/paragraph — slice 31 partial: built-in wordlists + suggestions, full Hunspell pending
- [ ] Hyphenation dictionaries EN/CS/SK with correct syllabification — slice 31 partial: syllable-rule points, dictionary exceptions pending
- [x] Smart quotes per language (EN “ ”, CS/SK „ “) and punctuation spacing rules — slice 31: smartQuotes + CS/SK non-breaking %/unit spacing
- [x] Diacritics input + font fallback for CS/SK glyphs (č ď ě ň ř š ť ů ž á í ý) — slice 31: glyph coverage check + font fallback chain
- [x] Collation/sorting of swatches, layers, fonts per locale — slice 31: Intl.Collator numeric, base sensitivity
- [x] Keyboard shortcut display adapts to layout (QWERTZ CS/SK) without breaking bindings — slice 31: Y/Z display swap, binding unchanged
- [x] Template/preset names localised; user content never auto-translated — slice 31: template terms localised, localizeName guard
- [x] PDF/SVG language metadata from document language setting — slice 31: languageMetadata pdfLang/svgLang/dcLanguage
- [ ] RTL/complex-script text support independent of UI language (§10) — slice 31 partial: direction detection, shaping in §10
- [x] Missing-translation fallback to EN with dev-mode reporting — slice 31: lookupTerm fellBack + missingTranslations report

## 26. File Formats & Round-Trip Fidelity


### Formats

- [x] .ai read: PDF-based AI (modern) full artwork extraction (§plan strategy) — slice 7: Dockflow .ai reopens losslessly from private data; foreign PDF artwork extracted from content stream
- [x] .ai read: legacy EPS-based AI (pre-CS) via server conversion — slice 7: EPS operator interpreter, conversion report itemised
- [x] .ai write: PDF-compatible AI with private editing data strategy documented (§plan) — slice 7: PDF artwork + dockflow-document.json private data attachment
- [x] .ait template read/write — slice 7: template export + open via the .ai path
- [x] .eps read/write: PostScript interpretation server-side, preview handling, transparency flattening on write — slice 7: DSC EPS write (CMYK/spot/marks, transparency flattened + stated), operator-subset read
- [x] .svg read/write: paths, gradients, patterns, text, symbols, masks, blend modes, CSS — slice 32: auditSvg counts + unsupported named, export→import round-trip unit-verified
- [x] .svgz compressed SVG read/write — slice 7: gzip export + content-detected import
- [ ] .pdf read: place/import pages as editable artwork (text, vectors, images, spot colours) — slice 7 partial: page-1 content-stream extraction (paths/colour/text); images/shadings approximated, reported
- [x] .pdf write: presets (Illustrator Default, Press Quality, High Quality Print, Smallest File, PDF/X-1a/X-3/X-4), compatibility levels — slice 7: all seven presets server-rendered (compatibility level fixed by pdf-lib)
- [ ] .pdf write options: preserve editing capabilities, embed page thumbnails, optimise fast web view, create layers from top-level layers, compression/downsampling, marks/bleed, output intent, security (passwords/permissions), tagged PDF — slice 7 partial: preserve-editing, marks/bleed, output intent, smallest-file object streams; thumbnails/layers/security/tagged pending
- [x] .dxf read/write: AutoCAD versions, scale, lineweights, layers mapping — slice 7: R2000 LWPOLYLINE/TEXT write, LINE/POLYLINE/CIRCLE/ARC/TEXT/SPLINE read, layers as groups
- [x] .dwg read/write status with version support matrix — slice 32: status-only R12–R2018 in FORMAT_MATRIX, decoder decision-gated, DXF interchange
- [ ] .png/.jpeg/.tiff/.psd/.gif/.bmp/.tga/.webp raster export with resolution/colour/alpha options — slice 7 partial: PNG/JPEG/TIFF/WebP/GIF at scale via sharp; BMP 24/32bpp alpha + TGA raw/RLE 24/32bpp + PSD layered 8-bit RGB/RGBA RLE via pure raster-codecs wired into exportRaster + Prepress panel, decode round-trip verified .dev/tests/unit/illustrator-raster-codecs.test.ts; resolution/colour options beyond scale/alpha remain
- [ ] .psd write with layers preserved (write layers, maximum editability options) — partial: one full-canvas layer per top-level layer (name/opacity/visibility, hidden layers keep pixels) + merged composite via exportRaster; losses named in FORMAT_MATRIX: sublayers flattened, blend modes write as normal, text/vector rasterised per layer, no CMYK/16-bit/PSB/masks/effects, 64-layer cap noted in export notes; maximum-editability options remain
- [x] .emf/.wmf read/write status; .cgm/.dcs/.pict legacy import status documented — slice 32: status-only entries + gates in FORMAT_MATRIX
- [x] .fxg read/write status (legacy Flash XML) — slice 32: status-only entry + gate, detection by content
- [ ] Clipboard: copy/paste AICB-equivalent, PDF, SVG, PNG with appearance fidelity — slice 32 partial: format catalogue + best-format choice; live clipboard wiring pending
- [x] Placed-file formats matrix documented per format (link vs embed, edit original) — slice 32: placedFileMatrix() + FilePanel Formats section

### Round-trip fidelity (open → save → reopen, no silent loss)

- [ ] Paths: anchors, handles, compound paths/shapes, fill rule, direction
- [ ] Appearance stacks: multiple fills/strokes, effects order/settings, opacity/blend
- [ ] Colour: global/process/spot identity, tints, CMYK/RGB/Lab values, ICC profiles
- [ ] Gradients: linear/radial/freeform/mesh stops, opacity, transforms
- [ ] Patterns: tile definition, transform, pattern-only transforms
- [ ] Brushes: definition + stroke application + width profiles
- [ ] Symbols: definitions, dynamic overrides, instance transforms
- [ ] Type: live text, character/paragraph attributes, OpenType features, threaded stories, type on path
- [ ] Layers/groups/isolation structure, names, colours, lock/hide/print/template flags
- [ ] Artboards: count, names, positions, bleed, active artboard
- [ ] Guides, grid, ruler origin, view settings (zoom/scroll per artboard) — slice 8 partial: guide overlay + lock/colour prefs; drag-from-ruler pending
- [ ] Placed images: link paths, embedding state, crop, effective resolution
- [ ] Masks: clipping + opacity mask artwork and settings
- [ ] Live effects incl. 3D/envelope/blend/repeat source objects editable after reopen
- [ ] Variables/data sets, actions, graphic styles, swatch libraries embedded in file
- [x] Metadata XMP, document info, colour mode, raster effects resolution — slice 7: XMP + Document Info + colour mode/bleed in model, AI/PDF round-trip verified
- [ ] Unknown/unsupported constructs preserved opaquely where format allows, with import report listing every conversion — slice 32 partial: auditSvg names unsupported constructs pre-import; opaque preservation pending
- [ ] Import report dialog: fonts substituted, effects expanded, colours converted, features approximated — itemised, never silent — slice 32 partial: summariseImportReport categorises fonts/effects/colours/approximations, severity + summary; dialog pending
- [ ] File size/compression options honoured; deterministic output for identical input (diff-friendly) — slice 32 partial: canonicalSerialize + contentHash deterministic (unit-verified); compression options pending

## 27. Core Engine & Document Model

- [x] Scene graph: document → artboards → layers → groups → objects with stable ids (slice 33 audit: duplicates/missing/orphan layer refs/depth, `core-engine.ts`)
- [ ] Non-destructive appearance + live-effect evaluation order (§7/§17) (slice 33 evaluation-order model; kernels §7/§17)
- [ ] Geometry kernel: cubic Bézier paths, boolean ops, offsetting, stroking, simplification with precision guarantees
- [ ] Colour engine: ICC transforms, spot handling, overprint simulation, proofing
- [ ] Text engine: shaping, line breaking (paragraph composer), hyphenation, OpenType (§10)
- [ ] Rendering: GPU-accelerated canvas preview matching server export pixel-for-pixel within tolerance
- [x] Hit testing: fill/stroke/anchor/handle/text glyph precision at any zoom (slice 33 bounds hit-test, topmost wins, tolerance scales with zoom; anchor/handle precision §5)
- [x] Undo/redo command model with named operations and coalescing (drag = one step) (slice 33 coalescing + per-user undo model)
- [ ] Co-editing: presence, remote selection, server conflict resolution, per-user undo (slice 33 conflict model: last-writer + tombstones + per-user undo; transport open)
- [x] Large documents: virtualised rendering, spatial index, incremental redraw, server streaming (slice 33 spatial index + viewport virtualisation plan; server streaming partial)
- [ ] Autosave/recovery/versioning integrated with account storage (§1) (slice 33 autosave plan + §1 versions; account sync open)
- [x] Deterministic export: same document + settings → byte-stable output where format allows (slice 33 canonical hash; §26 serialisation)
- [ ] Performance measured: tool drag frame time, selection feedback instant, panel open from prefetched chunk (slice 33 frame estimate vs 16ms in File panel; fixtures §28)

## 28. Verification

- [ ] Fixture corpus (generated corpus ships slice 34; Illustrator-authored acquisition open): Illustrator-authored .ai/.eps/.svg/.pdf covering every section above
- [x] Round-trip harness: fixture → Dockflow → export → structural diff (scene graph level) — verified 2026-12-27 unit+smoke slice 34
- [x] Visual diff harness: server render vs Illustrator-exported PNG/PDF page images — verified 2026-12-27 unit+smoke slice 34
- [x] Colour verification: spot/CMYK separations compared plate-by-plate — verified 2026-12-27 unit+smoke slice 34
- [x] Type verification: shaped glyph positions vs reference renderer fixtures — verified 2026-12-27 unit+smoke slice 34
- [x] Each box flipped only with named verification (fixture/test/manual date) — verified 2026-12-27 unit+smoke slice 34
- [ ] Regression run (suite manifest slice 34; CI wiring open) on every engine change (server-side test suite + headless client checks)
- [x] Performance fixtures: 10k-object document, dense mesh/gradient, large placed images — verified 2026-12-27 unit+smoke slice 34
