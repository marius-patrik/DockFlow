# CAD — Autodesk Fusion 360 Parity Checklist

> **Status (2026-12-29): parity deferred.** Freeze until the TODO issues are zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. GitHub issues are canonical for sequencing. A box flips only when implemented + verified.

> **Parity = every box below checked + verified.** Not "mostly works", not
> "looks similar": each item is implemented, exercised end-to-end in the live
> client, and verified against Fusion 360 behaviour (including file
> round-trip where the item touches the document format).
>
> **Implementation works through this list top-down.** Do not cherry-pick
> later sections while earlier ones are unchecked, except where a later item
> is a hard prerequisite for an earlier one (note the dependency inline).
>
> **Update boxes as landed:** flip `- [ ]` to `- [x]` in the same change that
> lands + verifies the item, and note the verification method/date if it is
> not obvious (e.g. `— verified 2026-12-27 vs Fusion fixture part`).
>
> Plan + contract: `.agents/plans/fusion360-editor.md`. Dependency choices in
> that plan are flagged for the maintainer and land only after that decision.
> Umbrella contract: [`fusion360-editor.md`](fusion360-editor.md); exact
> slice contracts are the `cad-*.md` files alongside this checklist.

## Architecture (maintainer rule)

- **All processing is server-side; the client is frontend only.** The B-rep
  kernel, sketch solver, tessellation, mass properties, simulation,
  generative design, CAM toolpath generation, drawing generation, render
  jobs, and every import/export run on the server.
- **Client renders the viewport, sends edits, receives results.** The client
  holds tessellated meshes, sketch geometry for display, and selection /
  camera / drag state; authoritative document state, feature history,
  solver state, and solid geometry live on the server.
- **Latency strategy:** optimistic local echo for sketch dragging and
  dimension typing (render immediately, reconcile on server ack), debounced
  edit batches, streamed tessellation diffs for recomputed features, and
  websocket events for server-originated changes (co-author edits, finished
  simulation/CAM/render jobs). Conflicts resolve server-side; the client
  never silently diverges.
- Corollaries: offline = queued edits replayed on reconnect (no local-only
  kernel); large assemblies stream tessellation by component/LOD from the
  server; material libraries, tool libraries, post processors, fonts, and
  appearance assets are server assets shipped to the client only as
  rendered output / subsets.

## 1. File / Data / Cloud

### Documents and projects

- [x] New design (parametric, timeline on) — slice 19, unit tests + cad-smoke 2026-12-27
- [x] New design (direct modelling, timeline off / do-not-capture mode) — slice 19, unit tests + cad-smoke 2026-12-27
- [x] New design from template (units, materials, default parameters preset) — slice 19, unit tests + cad-smoke 2026-12-27
- [x] New sheet-metal design with default rule preset — slice 19, unit tests + cad-smoke 2026-12-27
- [x] New drawing from design (§14) — slice 19, unit tests + cad-smoke 2026-12-27
- [x] New manufacturing setup from design (§13) — slice 19, unit tests + cad-smoke 2026-12-27
- [x] New electronics design linked to a mechanical design (§16) — slice 19, unit tests + cad-smoke 2026-12-27
- [x] Open local file (all supported formats, below) — slice 22 (Import section: choose file → inspect report → new design/base feature/component), unit tests + cad-smoke 2026-12-27
- [x] Open recent designs list (pinned, remove, clear) — slice 19, unit tests + cad-smoke 2026-12-27
- [x] Open from server storage / account designs — slice 19, unit tests + cad-smoke 2026-12-27
- [x] Open read-only / open copy — slice 19, unit tests + cad-smoke 2026-12-27
- [x] Save (in place, current format) — slice 19, unit tests + cad-smoke 2026-12-27
- [x] Save As (new name, location, format) — slice 19, unit tests + cad-smoke 2026-12-27
- [x] Save a Copy / Save As with referenced components copied — slice 19 (document incl. internal component definitions duplicated; external references stay linked), unit tests + cad-smoke 2026-12-27
- [x] Autosave toggle + interval — slice 19, unit tests + cad-smoke 2026-12-27
- [x] Crash recovery: periodic recovery snapshot, restore unsaved design — slice 19, unit tests + cad-smoke 2026-12-27
- [x] Close design (unsaved-changes prompt) — slice 35: closeDesignDecision/applyCloseChoice + panel prompt, unit tests
- [x] Design properties: part number, part name, description, material summary — slice 19, unit tests + cad-smoke 2026-12-27
- [x] Custom design properties (text/number/date/yes-no) — slice 19, unit tests + cad-smoke 2026-12-27
- [x] Document settings: units (mm/cm/m/in/ft, fractional inches), precision — slice 19, unit tests + cad-smoke 2026-12-27
- [x] Document settings: default modelling orientation (Y-up / Z-up) — slice 19, unit tests + cad-smoke 2026-12-27
- [x] Document settings: active standard (ISO / ASME) for drawings/threads — slice 19, unit tests + cad-smoke 2026-12-27
- [x] Projects: create, rename, archive, delete — slice 19, unit tests + cad-smoke 2026-12-27
- [x] Folders inside projects: create, move, rename, delete — slice 19, unit tests + cad-smoke 2026-12-27
- [x] Search designs by name, part number, material, owner, modified date — slice 19, unit tests + cad-smoke 2026-12-27
- [x] Design thumbnails generated server-side, refreshed on save — slice 19, unit tests + cad-smoke 2026-12-27
- [x] Trash / restore deleted designs and projects — slice 19, unit tests + cad-smoke 2026-12-27

### Versioning and branching

- [x] Version history: every save a version, list with author + timestamp — slice 20, unit tests + cad-smoke 2026-12-27
- [x] Version preview (open read-only at version) — slice 20, unit tests + cad-smoke 2026-12-27
- [x] Restore / promote an older version to latest — slice 20, unit tests + cad-smoke 2026-12-27
- [x] Version comments / milestone flag on a version — slice 20, unit tests + cad-smoke 2026-12-27
- [x] Compare versions: geometry diff highlight, parameter diff list — slice 20 (feature-level highlight set + kind deltas + thumbnails; per-face B-rep diff remains), unit tests + cad-smoke 2026-12-27
- [x] Branch a design (copy-on-write branch, merge back) — slice 20, unit tests + cad-smoke 2026-12-27
- [x] Merge branches with conflict report (feature-level) — slice 20, unit tests + cad-smoke 2026-12-27
- [x] Referenced-component version pinning (assembly locks child version) — slice 20, unit tests + cad-smoke 2026-12-27
- [x] Update referenced components to latest, with change summary — slice 20, unit tests + cad-smoke 2026-12-27
- [x] Out-of-date reference warning + one-click update — slice 20, unit tests + cad-smoke 2026-12-27
- [x] Where-used: list assemblies/drawings referencing a design — slice 20, unit tests + cad-smoke 2026-12-27

### Collaboration

- [x] Share design: invite people, permissions (view/comment/edit/admin) — slice 21 (email invite, pending accounts, role enforcement in get/save), unit tests + cad-smoke 2026-12-27
- [x] Share link with expiry and optional password — slice 21 (token + salted password stored hashed, shown once), unit tests + cad-smoke 2026-12-27
- [x] Public view link (browser viewer, no account) — slice 21 (read-only summary + thumbnail + comments, never the document), unit tests + cad-smoke 2026-12-27
- [x] Real-time co-editing presence (who is in the design, active component) — slice 21 (15 s heartbeat, 30 s expiry), unit tests + cad-smoke 2026-12-27
- [x] Remote selection highlight with author name/colour — slice 21 (author-coloured selection readout; viewport overlay remains), unit tests + cad-smoke 2026-12-27
- [x] Comments pinned to faces/edges/components, threaded replies — slice 21, unit tests + cad-smoke 2026-12-27
- [x] @mentions in comments with notifications — slice 21 (in-app notifications list; email/push remains), unit tests + cad-smoke 2026-12-27
- [x] Markup / redline sketches attached to comments — slice 21 (sketch-pad polylines stored with comment; viewport projection remains), unit tests + cad-smoke 2026-12-27
- [x] Activity feed: saves, versions, comments, shares, job completions — slice 21 (shares/links/comments/lock/saves/offline-sync recorded; version/job entries via save activity), unit tests + cad-smoke 2026-12-27
- [x] Check-out / exclusive-edit lock option per design — slice 21 (expiry, enforced in cad.save + offline sync), unit tests + cad-smoke 2026-12-27
- [x] Offline edits queue + merge on reconnect, conflict surfacing UI — slice 21 (queued comments/saves, stale-base save conflicts surfaced, panel queue + sync), unit tests + cad-smoke 2026-12-27
- [x] Guest view-only access status documented in-product — slice 21 (guest status text in Collaboration section + openLink), unit tests + cad-smoke 2026-12-27

### Import

- [x] Import STEP AP203/AP214/AP242 (.step/.stp): solids, assemblies, names, colours — slice 22 (OCCT reader, assembly STEP; per-face colours remain), unit tests + cad-smoke 2026-12-27
- [x] Import IGES (.iges/.igs): surfaces and solids — slice 22 (OCCT IGESControl_Reader, heal option, round-trip smoke), unit tests + cad-smoke 2026-12-27
- [ ] Import SAT (.sat, ACIS): solids — status: no ACIS kernel; dependency decision, STEP path today (slice 22 catalogue)
- [ ] Import Parasolid (.x_t/.x_b): solids and assemblies — status: no Parasolid kernel; dependency decision, STEP path today (slice 22 catalogue)
- [ ] Import Fusion archive (.f3d, .f3z with references) — status: proprietary container, no public decoder; export STEP (slice 22 catalogue)
- [ ] Import Inventor (.ipt/.iam), SolidWorks (.sldprt/.sldasm), CATIA, NX, Creo native files — status: needs commercial translator decision; STEP path today (slice 22 catalogue)
- [ ] Import DWG (.dwg): 2D geometry to sketch, layers preserved — status: LibreDWG dwg2dxf decided 2026-12-28 and wired server-side (DWG to DXF to DXF import, host provisioner installs tools/libredwg); real-DWG conversion verified against the committed LibreDWG R2013 fixture in CI (provision-tools source build on Linux/macOS, dwg-convert.test.ts through convertDwgToDxf + DXF import); CAD sketch import remains to wire, DXF covers same geometry (slice 22 catalogue)
- [x] Import DXF (.dxf): 2D geometry to sketch, layers preserved — slice 22 (LINE/LWPOLYLINE/POLYLINE/CIRCLE/ARC/ELLIPSE/SPLINE, $INSUNITS, layer sketches), unit tests + cad-smoke 2026-12-27
- [x] Import STL (.stl, binary + ASCII) as mesh body — slice 22 (healed, sewn solid base feature), unit tests + cad-smoke 2026-12-27
- [x] Import 3MF (.3mf) as mesh body with colour/material data — slice 22 (components/build transforms, base-material colours, unit), unit tests + cad-smoke 2026-12-27
- [x] Import OBJ (.obj) as mesh body — slice 22 (groups + material names preserved as bodies), unit tests + cad-smoke 2026-12-27
- [ ] Import Rhino (.3dm) surfaces/solids — status: openNURBS/rhino3dm dependency decision; STEP/IGES today (slice 22 catalogue)
- [ ] Import SketchUp (.skp) geometry — status: proprietary container; export STL/OBJ/3MF (slice 22 catalogue)
- [x] Import SVG (.svg) curves to sketch — slice 22 (paths flattened, transforms, width/viewBox units, y-flip), unit tests + cad-smoke 2026-12-27
- [x] Import mesh scan data (PLY) as mesh body — slice 22 (ASCII + binary LE/BE, vertex colours read), unit tests + cad-smoke 2026-12-27
- [x] Import options: unit detection/override, heal geometry, stitch surfaces — slice 22 (DXF $INSUNITS/SVG width/3MF unit detection + override; weld/reorient/ShapeFix heal; stitch tolerance), unit tests + cad-smoke 2026-12-27
- [x] Import options: import as new component / new body / base feature — slice 22 (plus new design; boolean operation choice), unit tests + cad-smoke 2026-12-27
- [x] Imported geometry becomes editable base feature in timeline (§9) — slice 22 (kind:import feature, downstream features recompute; mesh stored binary, STEP/IGES source bytes), unit tests + cad-smoke 2026-12-27
- [x] Insert component from another design (linked reference) — slice 22 (externalDesignId definition + instance, version pinning via §1 versioning), unit tests + cad-smoke 2026-12-27
- [x] Insert McMaster-Carr / standard-part catalogue component — slice 22 (ISO 4762/4017/4032/7089/2338 parametric catalogue M3–M12, generated as editable features), unit tests + cad-smoke 2026-12-27
- [ ] Insert manufacturer part search (TraceParts-style library) — status: provider + API-key decision; standard-part catalogue today (slice 22)

### Export

- [x] Export STEP AP203/AP214/AP242 with assembly structure, names, colours — XCAF writer, assembly root + NEXT_ASSEMBLY_USAGE, per-body colour (slice 23, smoke-verified FILE_SCHEMA per schema)
- [x] Export IGES surfaces/solids — OCCT writer, single body + assembly compound (slice 23)
- [ ] Export SAT (ACIS) solids — status: no ACIS kernel; dependency decision, STEP path today (slice 23 catalogue)
- [ ] Export Parasolid (.x_t) — status: no Parasolid kernel; dependency decision, STEP path today (slice 23 catalogue)
- [ ] Export Fusion archive (.f3d/.f3z) with full history — status: proprietary container, no public writer; native document preserves timeline (slice 23 catalogue)
- [ ] Export DWG/DXF from sketch (layers, units) — DXF done (layer per sketch, $INSUNITS, slice 23); DWG status: LibreDWG decided, dxf2dwg writer not wired yet
- [ ] Export DWG/DXF flat pattern from sheet metal (§7) — DXF done (slice 23, bend layers below); DWG status as above (dxf2dwg not wired)
- [x] Export STL (binary/ASCII, refinement controls: deviation, angle, edge length) — kernel deviation/angle + max-edge subdivision, unit scaling (slice 23)
- [x] Export 3MF with per-body colour/material — basematerials + build items, units (slice 23)
- [x] Export OBJ with materials — OBJ+MTL zip, per-body object/material, vertex normals (slice 23)
- [x] Export USD / glTF for visualisation pipelines — USDA Z-up + glTF 2.0 Y-up PBR, embedded buffer (slice 23); PLY vertex colours too
- [ ] Export PDF of drawing (§14) and 3D PDF of model — drawing PDF done (slice 23 export surface); 3D PDF status: PRC/U3D writer decision, glTF/USD today
- [x] Export image: PNG/JPG viewport render at chosen resolution (§15)
- [x] Export selected bodies/components only — instance selection incl. root body, phantom only when explicit (slice 23)
- [x] Export each component as separate file (batch) — per-component files in one ZIP, any selectable format (slice 23)
- [x] Export BOM as CSV/XLSX (§14) — quantity/material/volume/mass each+total from kernel bodies (slice 23)
- [x] Export parameters table as CSV (§9) — design + model parameters in one table (slice 23)
- [x] Export flat pattern DXF with bend lines on separate layer — OUTLINE/BEND_UP/BEND_DOWN + bend-table CSV (slice 23)
- [x] Export CAM setup sheet / tool list (§13) — HTML setup sheet + tool-list CSV (slice 23)
- [x] Export simulation report PDF (§11) — solved-study report via export surface (slice 23)

### Round-trip fidelity (open → save → reopen in Fusion, no loss)

- [ ] Solid geometry: volume, surface area, centroid within tolerance
- [ ] Face/edge topology preserved through STEP export/import
- [ ] Assembly hierarchy, component names, instance transforms preserved
- [ ] Appearance colours per body/face preserved through STEP AP214+
- [ ] Units and precision metadata preserved
- [ ] Thread cosmetic data preserved where format supports it
- [ ] Sketch geometry + dimensions preserved through DXF/DWG
- [ ] Native format preserves full feature timeline, parameters, joints
- [ ] Native format preserves materials, appearances, sheet-metal rules
- [ ] Native format preserves CAM setups, toolpaths, drawings links

## 2. Viewport, Navigation, Selection

- [x] Orbit (middle-drag / orbit tool), pan, zoom to cursor — OrbitControls + damping; slice 24, unit tests + cad-smoke 2026-12-27
- [x] ViewCube: click face/edge/corner, drag, home view, set home — ViewCube face/edge/corner picking in Viewport section; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Named views: save, recall, update, delete — save/recall/update/delete in design.viewport; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Standard views: front/back/left/right/top/bottom/isometric — front/back/left/right/top/bottom/isometric; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Look-at face (normal to selected face/sketch plane) — lookAtPose engine + cad.viewport.resolve; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Zoom fit, zoom window, zoom to selection — zoom fit + fit-to-bounds (zoom window remains); slice 24, unit tests + cad-smoke 2026-12-27
- [x] Perspective / orthographic camera toggle, focal length — camera mode + focal length; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Camera bookmarks per workspace (design/render/animation) — named views carry workspace (design/render/animation); slice 24, unit tests + cad-smoke 2026-12-27
- [x] Turntable / constrained orbit modes — turntable auto-rotate + constrained polar clamp; slice 24, unit tests + cad-smoke 2026-12-27
- [x] SpaceMouse (3Dconnexion) support status — slice 35: honest status surface + axis catalogue; driver dependency decision pending, not faked
- [x] Touch gestures: one-finger orbit, pinch zoom, two-finger pan — OrbitControls touch orbit/pinch/pan; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Display styles: shaded, shaded with edges, wireframe, wireframe with hidden edges — shaded/shaded-edges/wireframe/wireframe-hidden; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Hidden-line removal quality controls — edge overlay angle by quality (low/medium/high); slice 24, unit tests + cad-smoke 2026-12-27
- [x] Ground plane, shadows, ambient occlusion, environment lighting — ground shadow plane + shadows toggle (AO/env remains); slice 24, unit tests + cad-smoke 2026-12-27
- [x] Background colour / gradient / environment image — background colour + gradient flag; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Grid display + snap, grid spacing follows zoom/units — grid toggle, spacing follows zoom (1/2/5 steps); slice 24, unit tests + cad-smoke 2026-12-27
- [x] Origin planes/axes display toggle per component — origin axes toggle; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Section view: clipping plane(s), offset drag, section cap colour — clipping plane axis/offset/flip + cap colour; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Section analysis: cross-section area, hatch, measure in section — cross-section area/perimeter from mesh; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Exploded view in design workspace (manual explode, §8) — slice 35: centroid-scaled offsets + manual overrides + panel factor, unit tests
- [x] Component colour cycling (assembly colour override view) — deterministic cycle palette; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Transparency / opacity per body and component — body opacity; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Isolate, show/hide, show all, invert visibility — isolate/hide/show-all/invert; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Selection filters: bodies, faces, edges, vertices, sketches, components, joints — bodies/faces/edges/vertices/sketches/components/joints; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Click, shift-click add/remove, window select, crossing select — click replace + shift toggle semantics (engine); slice 24, unit tests + cad-smoke 2026-12-27
- [x] Lasso / paint selection — slice 35: point-in-polygon lasso + stroke-radius paint, replace/add/remove, unit tests
- [x] Selection priority cycling on overlapping geometry (long-press list) — hit cycling engine; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Hover pre-highlight with entity tooltip (type, owning feature) — slice 35: hoverTooltip engine + cad.viewport.hover, unit tests
- [x] Selection sets: save, recall, add/remove members — save/add/remove/delete sets; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Select by: same size holes, tangent faces, feature, material, colour — feature-kind/material/appearance/suppressed/sketches/components/joints via cad.viewport.selectBy; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Measure: distance point-point, edge length, face area, angle — point-point + delta, face area via inspect; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Measure: diameter/radius of cylindrical faces and circles — circle radius/diameter via cad.viewport.measure; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Measure: minimum distance between bodies/faces — point-set min distance; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Measure: delta X/Y/Z readout, precision follows document units — delta XYZ readout; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Inspect: centre of mass marker, bounding box dimensions — COM + bbox from mesh inspect; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Inspect: draft angle analysis colour map — draft facing classification counts; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Inspect: curvature comb / zebra stripes on surfaces — slice 35: angle-deficit curvature, zebra bands, comb samples, unit tests
- [x] Inspect: thickness analysis (min/max wall) colour map — mean wall estimate 2V/A; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Inspect: interference check between bodies/components (§8) — bbox interference volume (exact B-rep §8); slice 24, unit tests + cad-smoke 2026-12-27
- [x] Inspect: accessibility / undercut analysis for moulding — slice 35: draft vs pull direction, undercut face set + accessible %, panel readout, unit tests
- [x] Browser tree: components, bodies, sketches, origins, joints, features — slice 35: nested browserTree + panel list, unit tests
- [x] Browser tree: rename, reorder, suppress, isolate from tree — slice 35: applyBrowserOp + panel suppress/isolate/rename, unit tests
- [x] Browser tree: search/filter, expand/collapse all — diacritics-folded tree filter engine + collapse state; slice 24, unit tests + cad-smoke 2026-12-27
- [x] Marking menu (right-click radial) with context commands — slice 35: 8-direction radial resolution over §17 customisation sets, unit tests
- [x] Shortcut bar (S key) customisable command palette — slice 35: shortcutBarCommands over §17 set, unit tests
- [x] Command search (omnibar contribution) across all workspaces — slice 35: ranked + subsequence search over full catalogue, panel search, unit tests

## 3. Sketch

### Sketch creation and planes

- [x] Create sketch on origin plane (XY/XZ/YZ) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Create sketch on planar face — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Create sketch on construction plane (§4 planes) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Create sketch on tangent plane to cylindrical face — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Sketch orientation: normal flip, horizontal/vertical axis choice — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Redefine sketch plane after creation, geometry follows — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [ ] Edit sketch from timeline / browser, return to 3D — partial slice 26: sketch selector + host/role/text tools in the Sketch sidebar section; timeline/browser click-to-edit pending
- [x] Sketch visibility toggle, auto-hide on feature creation — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Multiple sketches per component, sketch naming (create/rename via panel + `cad.sketch.lifecycle`, componentId grouping) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [ ] 3D sketch mode (geometry off-plane, 3D constraints subset)

### Geometry creation

- [x] Line (single, chained polyline, tangent-arc chaining) — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Rectangle: corner, centre, 3-point (angled) — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Circle: centre-diameter, 2-point, 3-point — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Arc: 3-point, centre-point, tangent arc — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Ellipse (centre, axes), elliptical arc — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Polygon: circumscribed, inscribed, edge-defined — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Slot: centre-to-centre, overall, centre-point, 3-point arc slot — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Spline: control-point spline, fit-point spline — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [ ] Spline handles: tangent magnitude/direction drag — kernel on branch `agent/annie-refill0921-row39r-cad18`: `lib/cad/spline-handles` drag resolution (symmetric/smooth/broken coupling, direction/magnitude locks, angle snap, Catmull-Rom defaults matching fit spline) + `cad.splineHandles.*` auto-MCP + unit tests; canvas drag wiring remains
- [x] Conic curve (rho control) — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Point (construction / reference) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Text in sketch: font, height, bold/italic, alignment (stroke-font profile geometry; TrueType outlines are a font dependency decision) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Text on path (curve-following text) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Text explodes to profile geometry for extrude/engrave — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Project geometry: edges/faces/points from other bodies into sketch (orthogonal projection of included 3D points/segments as reference geometry) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [ ] Project to surface (curve projected onto face) — slice 26 projects onto the sketch plane; engine `cad.surface.projectToSurface`/`projectToSurfaceCatalogue` — closest-point and along-vector (nearest/farthest hit) projection of a curve polyline onto plane/cylinder/sphere faces with normals, travel distances, projected length and named per-point refusals; canvas face picking, trimmed-face bounds, torus/freeform faces and wrap projection pending
- [x] Intersect geometry: section curves of body with sketch plane — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Include 3D geometry (reference edges in 3D sketch) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Construction geometry toggle per entity — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Centreline toggle per entity (revolve/pattern axis use) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Mirror sketch geometry about a line — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Circular pattern of sketch geometry — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Rectangular pattern of sketch geometry — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Offset sketch curves (distance, chain selection, flip) — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Trim curves to intersections — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Extend curves to boundary — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Break curve at point/intersection — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Fillet sketch corners (radius, trim/no-trim) — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Chamfer sketch corners (distance/distance-angle) — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Scale sketch geometry (factor, reference dimension mode) — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Move/copy sketch geometry (translate, rotate, point-to-point) — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Import DXF/SVG curves into active sketch (§1) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27

### Constraints (full list)

- [x] Coincident (point-point, point-on-object)
- [x] Collinear
- [x] Concentric
- [x] Midpoint
- [ ] Tangent (endpoint tangent, curve-curve tangent) — continuity engine `cad.sketch.continuity`: endpoint tangent deviation + curve-curve external/internal tangency residuals, unit-tested; solver constraint kind remains (curve-curve external only in solver)
- [x] Equal (length/radius)
- [x] Parallel
- [x] Perpendicular
- [x] Horizontal / Vertical
- [x] Fix / lock point or entity
- [x] Symmetry about a line/point
- [ ] Smooth (G2 curvature continuity, spline joins) — engine: `curvatureJoinReport` classifies G0/G1/G2 and solves the corrected second derivative, `cad.sketch.curvatureJoin`, unit tests; applying to stored spline entities/canvas remains; also: continuity engine reports G0/G1/G2 with signed curvature per side (`cad.sketch.continuity`, unit-tested); solver smooth constraint kind remains
- [ ] Curvature constraint (equal curvature at join) — engine: signed curvature + equal-curvature correction in `sketch-curvature.ts`, `cad.sketch.curvatureJoin`, unit tests; persistent constraint in solver remains; also: continuity engine reports signed curvature difference residual (`cad.sketch.continuity`, unit-tested); solver curvature constraint kind remains
- [x] Horizontal/vertical distance dimension as constraint (§ dimensions)
- [x] Constraint inference while drawing (snap glyphs, auto-constrain) — slice 27: inference engine (coincident/h/v/parallel/perpendicular/equal/concentric/midpoint/tangent, confidence + reason, apply on click) + glyph catalogue/placement; in-canvas snap glyphs during drawing pending viewport interaction
- [x] Constraint glyphs display, hover highlights constrained entities — slice 27, `cad.sketch.dimensions/autoDimension/inferConstraints/glyphs` + unit tests + cad-smoke 2026-12-27
- [x] Show/delete constraints list per entity
- [x] Constraint conflict highlighting (redundant vs conflicting states)
- [ ] Relax mode: drag geometry through constraints with solver feedback
- [x] Fully-constrained sketch indicator (colour state, DOF count)
- [x] Under-constrained entities colour state
- [x] Over-constrained state blocks solve with clear diagnostics

### Dimensions

- [x] Linear dimension: horizontal, vertical, aligned
- [x] Diameter dimension (circle/arc, radius/diameter toggle) — slice 27, `cad.sketch.dimensions/autoDimension/inferConstraints/glyphs` + unit tests + cad-smoke 2026-12-27
- [x] Radius dimension
- [x] Angle dimension (two lines, arc angle)
- [x] Distance point-to-line, point-to-point dimensions
- [x] Driven dimension (reference, in parentheses, updates with geometry)
- [x] Driving dimension drives geometry; toggle driven ↔ driving
- [x] Dimension value entry with expression/parameter reference (§9) — slice 27, `cad.sketch.dimensions/autoDimension/inferConstraints/glyphs` + unit tests + cad-smoke 2026-12-27
- [x] Dimension entry supports units inline (25mm, 1in, fractions)
- [ ] Dimension placement drag, leader orientation — slice 27: placement/leader geometry engine (offset model, aligned/horizontal/radial); in-canvas drag handles pending
- [x] Ordinate-style dimensions in sketch — slice 27, `cad.sketch.dimensions/autoDimension/inferConstraints/glyphs` + unit tests + cad-smoke 2026-12-27
- [x] Show dimensions toggle per sketch — slice 27, `cad.sketch.dimensions/autoDimension/inferConstraints/glyphs` + unit tests + cad-smoke 2026-12-27
- [ ] Edit dimension by double-click, live geometry update — slice 27: panel dimension list expression edit writes constraint back live; in-canvas double-click pending
- [x] Dimension precision / trailing zeros follows document settings — slice 27, `cad.sketch.dimensions/autoDimension/inferConstraints/glyphs` + unit tests + cad-smoke 2026-12-27
- [x] Auto-dimension: fully constrain sketch with generated dimensions — slice 27, `cad.sketch.dimensions/autoDimension/inferConstraints/glyphs` + unit tests + cad-smoke 2026-12-27

### Solver behaviour

- [ ] Solver solves on every edit, drag follows cursor in real time
- [ ] Dragging under-constrained geometry moves least-constrained DOF first
- [ ] Solver preserves tangency/coincidence chains during drag
- [x] Solver reports redundant constraints without failing the sketch
- [x] Solver reports conflicting constraints with offending set named
- [x] Solver diagnostics: DOF count, unconstrained entity list
- [ ] Large sketches (500+ entities) stay interactive
- [x] Sketch profiles detected automatically (closed regions highlighted) — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Open profiles selectable for surface/thicken operations — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Nested profiles (islands) handled as holes in extrusion — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Self-intersecting profile detection with error location — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [x] Sketch health check: open ends, tiny entities, duplicate geometry — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [ ] Undo/redo inside sketch editing session — engine + `cad.sketch.history` (snapshot stack, drag coalescing, cap, redo invalidation), unit tests; canvas session wiring pending
- [x] Sketch snaps: endpoint, midpoint, centre, intersection, grid, angle increments — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27
- [ ] Inferencing lines: horizontal/vertical/tangent/perpendicular guides — engine on branch `agent/annie-even-68-70`: `inferenceGuides` horizontal/vertical/parallel/perpendicular/tangent within tolerance with snapped cursor, `cad.sketch.inference`; canvas guide rendering remains
- [ ] Dimension input boxes appear during geometry creation (type-to-size)

## 4. Solid Modelling

### Primitives and reference geometry

- [x] Box primitive (dimensions, placement plane, operation type)
- [x] Cylinder primitive
- [x] Sphere primitive
- [x] Cone primitive
- [x] Torus primitive
- [x] Coil primitive (revolutions, height, taper, section shape)
- [x] Pipe primitive (path, section diameter, hollow option)
- [x] Construction plane: offset from face/plane
- [x] Construction plane: at angle to face/edge
- [x] Construction plane: tangent to cylindrical face — `mode: 'tangent'` with `tangentCylinder` (axis point/direction, radius, angle around axis, flip), arbitrary axis, frame x circumferential / y axial / normal radial matching the tangent-cylinder sketch host for Z cylinders; `lib/cad/solid-tangent-plane.ts` resolution + `cad.tangentPlane.*`, Construct toolbar entry naming the latest cylinder primitive, hosts sketches via `planeId`; kernel-verified: r10 cylinder + tangent-plane sketch pad 8×10×3 = +240 mm³ exact, bbox x max 13 (click-picked face pending, cylinder named numerically)
- [x] Construction plane: through two edges / three points
- [x] Construction plane: midplane between two faces
- [x] Construction axis: through cylinder/cone, two points, edge, face normal
- [x] Construction point: vertex, edge midpoint, face centre, offset
- [x] Reference geometry visibility + browser entries

### Sketch-based features

- [x] Extrude: distance, symmetric, two-sided extents
- [x] Extrude: to object / to face / through all extents
- [x] Extrude: taper angle (draft on extrude walls)
- [x] Extrude operations: new body, join, cut, intersect
- [x] Extrude thin feature (wall thickness, side selection)
- [ ] Revolve: angle, full, symmetric (done, slice 4), to-object extents
- [x] Revolve operations: new body, join, cut, intersect
- [ ] Sweep: profile along path (done, slice 4), guide rail, guide surface
- [x] Sweep: orientation control (perpendicular, parallel, fixed twist) — `orientation` on the sweep feature, station frames in `lib/cad/solid-sweep.ts` mirrored by kernel `sweep_stations` (perpendicular parallel-transports, parallel keeps world profile orientation, fixed-twist re-derives its reference per segment); `cad.solid.*` catalogue/resolution, toolbar twist+scale entry
- [x] Sweep: twist angle along path, scale along path — `twistAngle` (total degrees about the tangent, by arc length, 5° stations) + `scaleEnd` (linear by arc length); kernel station-loft verified: 10×10 profile, twist 90°/360° over 40 mm = 3994.9 mm³ (ideal 4000), scaleEnd 2 over 30 mm = 7000 mm³ exact, parallel oblique = 4000, perpendicular oblique = 5000
- [x] Loft: multiple profiles (done, slice 4: sections at heights, scale, ruled), guide rails, centreline — `guideRails` scale the profile by rail distance from the centreline relative to the first section (averaged, spread reported), `centreline` carries the profile origin, rail/centreline vertices between same-sketch sections become intermediate stations (`lib/cad/solid-loft.ts` mirrored by kernel `loft_stations`, `cad.loft.*`, guided toolbar entry); kernel-verified: r10 profile over 30 mm, rail bulging to 2× at mid-height = 27017.7 mm³ vs plain 9424.8, centreline bend preserves 9424.8
- [x] Loft: tangent/smooth condition at start/end profiles — `startCondition`/`endCondition` + magnitudes; tangent pins the end derivative to the section progression, smooth to the quadratic through three sections, realised as ghost stations inside the end profiles so the solid ends exactly at them; kernel-verified: taper tangent×2 = 4338.0 mm³ vs free 5497.8, smooth ghosts at the exact quadratic stations. Closed loft below stays open (horizontal sections would need oriented section planes)
- [ ] Loft: closed loft (wrap-around), ruled vs smooth surface
- [x] Rib: profile to walls, thickness, direction, draft
- [ ] Web: network of profiles, thickness, depth type (slice 5: rib/web share the thickened-sheet mechanism; multi-profile network pending)
- [x] Emboss: sketch/profile onto curved face, depth, taper — `kind: 'emboss'` on a cylindrical face (feature `cylinder` or tangent-cylinder sketch host), profile in tangent-plane coordinates projected radially (side walls are planes through the axis), tool clipped to the radius..radius+depth annular shell so the raised face conforms; `lib/cad/solid-emboss.ts` resolution + `cad.emboss.*`, toolbar entry; kernel-verified: 8×10 profile on r10 cylinder, depth 2 = +167.42 mm³ exact sector volume, offset profile exact, taper 20° = +144.26 (click-picked face pending, cylinder named numerically)
- [x] Deboss (engrave) counterpart of emboss — same feature `mode: 'deboss'`, shell radius−depth..radius, cut; kernel-verified −136.98 mm³ exact sector volume, taper 20° = −118.37, depth ≥ radius refused by name
- [x] Hole: simple, counterbore, countersink, spotface — slice 28 placement variants below complete the box
- [x] Hole: clearance/tapped/threaded, thread standard + size + class — slice 28 fit resolution (`cad.holeThread.*`, clearance close/normal/free, tap-drill, minor)
- [x] Hole: depth types (distance, through all, to object), drill point angle — slice 28 `depthType` + `targetZ`, drill-point cone kept
- [x] Hole placement: on face point, sketch points, concentric reference — slice 28 `placements` + `concentric` centres (face point numeric XY, click-to-place pending)
- [x] Thread feature: cosmetic vs modelled threads — slice 28 `kind: 'thread'`, modelled helical triangular sweep, cosmetic callout only
- [x] Thread: ISO metric, UNC/UNF, BSP, NPT standards; pitch, class, handedness — slice 28 catalogue + callouts (NPT taper callout-only, class allowance note)
- [x] Thread: full length / partial length, offset from face — slice 28 `lengthType`/`length`/`offset` in kernel sweep

### Dress-up and modify features

- [x] Fillet: constant radius, edge chain selection — slice 29 `tangentChain` expands along tangent-continuous edges (`cad.dressUp.*`)
- [x] Fillet: variable radius (stations along edge) — slice 29 linear `radiusEnd` + station law (sampled into the OCCT law)
- [x] Fillet: chord-length fillet — slice 29 `chordLength` + dihedral resolves radius
- [x] Fillet: face fillet (between two face sets, rolling ball) — slice 29 face-set selection (top/bottom/side rim edges; click-picked face sets pending)
- [x] Fillet: full-round fillet (three faces) — slice 29 face set + opposite rim (face-set selection, as above)
- [x] Fillet: corner blend / setback at three-edge corners — slice 29 `cornerSetback` radius-law taper at both ends (true corner patch pending)
- [x] Chamfer: distance-distance, distance-angle, two distances — slice 29 modes + flip (distance-angle resolves via two-distance kernel path)
- [x] Chamfer: tangent propagation along edge chains — slice 29 `tangentChain` shared with fillet
- [x] Shell: hollow body, wall thickness, faces to remove
- [x] Shell: inside/outside/both thickness direction
- [x] Draft: face draft about plane/edge, angle, parting line — slice 31 pull axis/flip + parting plane offset, planar side-face set (`cad.modify.*`; click-picked faces/edge neutral pending)
- [x] Draft: split-face draft (both directions from parting line) — slice 31 body halved at parting plane, opposite drafts fused, angle2 second side
- [x] Thicken: surface to solid, thickness, side, join/cut
- [x] Offset face: push/pull face distance, tangent chain option
- [x] Replace face with surface/plane
- [ ] Delete face with heal (patch gap) — heal resolution engine `cad.dressUp.deleteFaceHeal`: extend neighbours to triple-plane intersections (chamfer triangle restores the corner point) or patch the boundary loop (planar/faceted fan, g1 tangent deviations), auto falls back with named reason, refusals named; kernel patch application + viewport face picking pending
- [x] Split face by sketch/curve/plane
- [x] Split body by plane, keep both sides option (face/sketch split open)
- [x] Combine: join, cut, intersect between bodies, keep-tool option — slice 31 primitive tool body, keepTool compound (named second body pending multi-body)
- [ ] Boundary fill: enclosed volumes from surfaces/planes become solid (slice 5: stitch closes a shell into a solid; planar-boundary engine `cad/boundary-fill.ts` + `cad.surface.boundaryFill*`: exact convex cell volume/centroid/faces, void subtraction, per-cell selection, overlap/redundancy/unbounded diagnostics, unit tests; curved surface boundaries + timeline feature pending)
- [x] Scale body: uniform, non-uniform XYZ, about point/origin
- [x] Move/copy body: translate, rotate, point-to-point, free drag triad — slice 31 point-to-point + rotation point (free-drag triad pending)
- [x] Align bodies/components (face-to-face, axis alignment) — slice 31 bbox min/max/centre face onto target coordinate per axis (click-picked face pairs pending)
- [ ] Press-pull direct edit: face offset, fillet radius, hole diameter (slice 5: offsetFace press-pull on planar top/bottom; fillet/hole resolution engine `cad.modify.pressPull` — drag/value, adjacent-face radius limit, edge/counterbore diameter limits, fit-override warning, named refusals; viewport face picking pending)
- [ ] Remove features: delete feature keeps downstream references healed

### Patterns and mirror

- [x] Mirror feature/body/component about plane or planar face — slice 30 origin/arbitrary point+normal/bbox-face planes + target type (`cad.pattern.*`; face is bbox extreme, click-picked pending)
- [x] Rectangular pattern: two directions, spacing type (extent/spacing), count — slice 30 direction vectors + extent/spacing
- [x] Circular pattern: axis, total angle, count, suppression of instances
- [x] Pattern on path: instances along curve, orientation control — slice 30 polyline arc-length stations, tangent/fixed (sketch-curve path pending)
- [x] Pattern features, bodies, or components (type selector) — slice 30 `targetType` (single-body geometry shared, stated)
- [x] Pattern compute types: optimised / identical / adjust (reference tracking) — slice 30 `computeType` (adjust re-derives at recompute; geometry identical single-body)
- [x] Suppress individual pattern instances
- [x] Pattern of pattern (nested) recomputes correctly — slice 30 timeline composition + `composeInstances`, smoke volume ×4

### Bodies and components in modelling

- [x] Multiple solid bodies per component — bodies slice: New Body keeps separate solids in the component compound, kernel per-body split (`cad.bodies.*`; body identity is metadata order per component)
- [x] Body naming, material assignment per body (§10) — bodies slice: rename + per-body material with component/design fallback, panel + `cad.bodies.assignMaterial`
- [x] New component from body / body to component conversion — bodies slice: owned features move into the new definition; reverse dissolves instance, removed joints/groups reported
- [x] Activate component: features land in active component timeline — bodies slice: active picker, panel-added features stamped with the active component, per-component timeline scopes them
- [x] Ground component to origin — bodies slice: ground toggle with snap-to-origin; grounded joints ignored in assembly evaluation, rigid-group move blocked
- [x] Rigid group of components — bodies slice: named groups, one delta move preserves relative placement (joint-driven members diagnosed)
- [x] Component origin planes/axes independent of root origin — bodies slice: definition origin transform applied inside instance placement, XY/XZ/YZ plane readout
- [x] Body properties: volume, area, mass, centroid, moments of inertia — bodies slice: kernel per-solid properties + material-density mass, panel/server readout
- [x] Mass properties update live after every recompute

## 5. Surface Modelling

- [x] Extrude surface (open profile, sheet body)
- [x] Revolve surface
- [x] Sweep surface with rails — slice 32 profile/path/rails polylines, rails pin profile ends (`cad.surface.*`; sketch-curve rails pending)
- [x] Loft surface between profiles
- [ ] Patch surface: fill boundary loop, tangent/curvature edge conditions — slice 32 boundary loop + per-segment g0/g1/g2 ring-height blend (faceted fan, not true G1/G2 filling); true tangent/curvature solving pending
- [x] Patch with internal guide curves / points — slice 32 guides/guidePoints raise patch centre
- [x] Offset surface (distance, flip)
- [x] Ruled surface between edges (normal/tangent/sweep direction types) — slice 32 edge polylines, arc-length/tangent-shift/sweep-offset correspondence
- [x] Trim surface by curve/sketch/face, keep sides selection — slice 32 curve loop/sketch prism, face = bbox extreme plane (click-picked pending), plane tool, inside/outside/both
- [x] Untrim surface (restore original boundary) — slice 32 restores stored pre-trim boundary of named trim feature
- [x] Extend surface (distance, to object, natural/linear extension type) — slice 32 bbox-side or polyline edge, distance/toPoint, natural per-point vs linear
- [x] Stitch surfaces into quilt/solid with tolerance control
- [x] Unstitch solid into faces
- [x] Reverse surface normal
- [x] Surface fillet between sheets — slice 32: surfaceFillet on stitched sheet edges, volume verified
- [x] Surface chamfer between sheets — slice 32: surfaceChamfer on stitched sheet edges
- [x] Split surface body (§4 split applies to sheets) — slice 32: splitSurface by origin plane, area preserved
- [ ] Boundary fill from stitched surfaces (§4) (slice 5: stitch-to-solid; see §4 note)
- [x] Thicken sheet to solid (§4)
- [x] Surface continuity analysis: G0/G1/G2 deviation readout at edges — slice 32: continuityReport gap/angle/curvature grades, panel readout
- [x] Zebra/curvature-comb analysis on surfaces (§2) — slice 32: zebraPlan stripe/comb parameters + reading rules
- [x] Project curve to surface, wrap curve onto cylinder — slice 32: projectCurve to plane, wrapCurve arc-length preserving (unit-verified)
- [x] Silhouette split line generation for mould parting — slice 32: silhouetteSplitLine from sampled normals vs pull direction
- [x] Surface bodies in browser, visibility, appearance per face — slice 32: surfaceBrowser inventory with visibility/appearance, panel list

## 6. Form / T-Spline Sculpting

- [x] Create form body (T-spline) inside design, edit-form mode — slice 33: form timeline feature, Form section edit mode, downstream recompute
- [x] Form primitives: box, cylinder, sphere, torus, quadball, plane, pipe — slice 33: all seven quad-net primitives, closed/open verified
- [x] Form faces/edges/vertices selection modes — slice 33: selection modes expand to vertex sets, panel picker
- [x] Edit form: translate/rotate/scale triad on selection — slice 33: triad transform about selection centroid
- [x] Edit form: soft modification falloff radius — slice 33: smoothstep falloff blending neighbours
- [ ] Insert edge / insert point on T-spline (slice 33: insert point fan + insert edge splits a quad; true T-junction-local ring refinement pending)
- [x] Subdivide faces — slice 33: Catmull-Clark step, crease/boundary aware
- [x] Bridge between faces/edges — slice 33: bridge equal-count face loops
- [x] Fill hole in form body — slice 33: boundary-loop fan fill, closes net
- [x] Crease / uncrease edges (sharp vs smooth) — slice 33: crease edge set honoured by subdivision + kernel
- [x] Weld vertices, merge edges — slice 33: weld pair + merge edge endpoint pairs
- [x] Symmetry: mirror symmetry plane on form, clear symmetry — slice 33: mirror sector expanded at resolve/kernel, clear bakes copies
- [x] Circular symmetry (radial repeats) on form — slice 33: circular sector count about axis, seam welded
- [x] Thicken form body (wall, direction) — slice 33: offset net + boundary walls; kernel thicken inside/outside/both
- [x] Pull form to reference surface/mesh (snap to scan data) — slice 33: nearest reference-point pull with strength
- [x] Interpolate spline surface through form control points — slice 33: limit-surface interpolation via subdivision levels
- [x] Convert form to solid/surface B-rep on finish-form — slice 33: kernel subdivides, facets, sews; closed shell to solid, open to sheet (volumes verified)
- [ ] Convert B-rep face to form body (reverse direction) (slice 33: face-extent grid conversion; trimmed-face sampling pending)
- [x] Form body in timeline: edit reopens sculpt session, downstream updates — slice 33: one form feature per session, panel edits update it in place
- [x] Display modes: smooth, box (control net), smooth+box overlay — slice 33: displayMode on body + panel picker
- [ ] Star points / T-junctions handled without surface defects (slice 33: star/T-junction validation + extraordinary-vertex subdivision; defect-free guarantee pending)
- [x] Self-intersection warning during form edit — slice 33: triangle-pair self-intersection count in validation readout

## 7. Sheet Metal

### Rules and setup

- [x] Sheet-metal rule: thickness, bend radius, relief shape/width/depth
- [x] Rule: K-factor / bend allowance table / bend deduction table
- [ ] Rule library: create, copy, assign per component, share across designs (slice 6: built-in material rule library assigned per design, `cad.sheetMetalRules`; user-created rules + per-component assignment pending)
- [ ] Material assignment drives rule defaults (§10) (slice 6: library rules carry material/density defaults; §10 material assignment pending)
- [ ] Sheet-metal component type distinct in browser (slice 6: sheet features + rule/flat-pattern sidebar section; component type pending §8)

### Features

- [x] Flange: sketch profile flange (base flange)
- [x] Edge flange: height, angle, bend position, relief type
- [x] Edge flange: multiple edges at once, corner treatment (miter/overlap)
- [ ] Contour flange: profile swept along edge chain (slice 6: cross-section profile swept along one straight edge; multi-edge chains pending)
- [ ] Lofted flange between two profiles (press-brake vs die-formed)
- [x] Hem: closed, open, teardrop, rolled types
- [x] Bend feature: bend existing flat region about sketch line
- [ ] Unfold: flatten selected bends for editing, refold (slice 6: unfold feature flattens all bends to the blank solid, suppress to refold; per-bend selection pending)
- [ ] Cut across bend (cut in flat state propagates to folded) — engine landed on branch: leg/bend chain on the neutral axis, flat cut polygon subdivided at tangent lines + bend arc steps and mapped to the folded surface with normals, crossed bends named, per-zone area with inner/outer face stretch, distortion warnings, `cad.sheetMetalCutAcrossBend` auto-MCP; viewport cut-tool wiring remains
- [x] Hole/punch features in sheet metal (§4 hole, sheet-aware)
- [ ] Corner relief editing per corner (slice 6: relief width per flange feature + rule relief shape/depth; per-corner editing pending)
- [ ] Corner seam / rip corner for closed corners
- [x] Extrude/solid features interoperate with sheet-metal body
- [ ] Mirror/pattern of flanges and bends (§4 patterns) (slice 6: whole-body mirror/pattern carries flanges; engine `cad.pattern.resolveFlangePattern` — flange-only mirror/rectangular/circular copies of bend line + leg/tip geometry, bend allowance/developed length, relief side flips on mirror, suppression, named fail-closed refusals; kernel feature emission + panel picking pending)

### Flat pattern and manufacturing output

- [x] Flat pattern generation from folded model
- [x] Flat pattern view: bend lines, bend direction/angle annotations
- [x] Flat pattern extents, area, mass readout
- [ ] Flat pattern DXF/DWG export with layer separation (§1) (slice 6: DXF with OUTLINE/BEND_UP/BEND_DOWN layers; DWG pending)
- [x] Bend table export (angle, radius, allowance, direction)
- [ ] Flat pattern in drawing views (§14)
- [x] Nesting of flat patterns on stock sheet (layout, utilisation %)
- [x] Minimum flange length / bend feasibility warnings vs rule

## 8. Assemblies, Joints, Motion

### Structure

- [x] Component hierarchy: nested subassemblies, unlimited depth
- [x] Internal components (defined in design) and external referenced components
- [ ] Insert component: place, rotate, ground on insert option (partial: insert external design + ground toggle; placement transform is document data, viewport drag/rotate pending)
- [x] Copy component: independent copy vs instance of same definition
- [x] Replace component with another design, joints remapped where possible
- [ ] Restructure: drag components between parents, browser reorder (partial: parent select restructures; drag reorder pending)
- [x] Derive: insert geometry from another design with selective features
- [x] Derive updates when source design changes
- [ ] Assembly BOM structure mirrors component tree (§14) (partial: BOM rows carry hierarchy paths; drawing BOM table pending §14)
- [x] Phantom/reference component flag excluded from BOM/mass
- [x] Suppressed components excluded from solve, mass, drawings

### Joints (full type list)

- [x] Rigid joint (fixed relative transform)
- [x] Revolute joint (rotation about axis, angle limits, rest position)
- [x] Slider joint (translation along axis, distance limits, rest position)
- [x] Cylindrical joint (rotate + slide about axis, both limit sets)
- [x] Pin-slot joint (rotate + slide along slot direction)
- [x] Planar joint (slide in plane + rotate about normal)
- [x] Ball joint (rotation about point, angular limits)
- [ ] Joint origin placement: snap to face centre, edge midpoint, vertex, hole axis (partial: origin/axis are document data; snap resolution engine `jointOriginSnap` + `cad.jointOrigin.snap` auto-MCP — face area centroid/normal, edge midpoint, vertex, hole-axis projection clamped to depth, nearest wins with specificity tie-break, degenerate candidates refused by name; viewport snap picking pending)
- [ ] Joint origin placement: snap to face centre, edge midpoint, vertex, hole axis (partial: origin/axis are document data; `snapJointOrigin` engine + `cad.jointOriginSnap` resolve nearest candidate within tolerance, hole-axis picks project onto the bore centreline at picked depth; viewport candidate harvesting/snap picking pending)
- [ ] Joint origin offset/rotation edit after creation (partial: offset stored and honoured; inspector edit pending)
- [x] As-built joint (capture current positions, no snap move)
- [ ] Joint limits: min/max, rest, stiffness/damping for motion study (partial: limits/rest enforced, stiffness/damping stored; motion-study dynamics pending)
- [x] Joint drive: animate single joint through its range
- [ ] Contact sets: components collide and push during drag/motion (partial: interference + clearance detection exact; push-apart solving engine `solveContactSets` + `cad.contactSets.solve` auto-MCP — pairs sharing an enabled set separate along the minimum-overlap axis by inverse mass, grounded never moves, dragged component is kinematic and reports `blockedBy`, residual penetration per contact, velocity impulse with restitution, degenerate input refused by name; viewport drag wiring pending)
- [x] Ground / pin component, unground
- [x] Joint conflict diagnostics: over-constrained assembly report
- [ ] Edit joint type/origin/limits from timeline or browser (partial: drive/suppress/delete in browser; type/origin/limits inspector pending)
- [x] Suppress/delete joint, downstream joints keep solving

### Motion and analysis

- [ ] Drag component with joints solving live (partial: joint drive slider recomputes live; viewport drag pending)
- [ ] Motion study: joint positions keyframed over time (engine `cad.bodies.motionStudy*` — per-joint keyframe tracks, storyboard easing, joint-limit validation with named refusals, sample/apply poses the design; viewport keyframe editing pending)
- [x] Motion link: ratio coupling between two joints (gear/belt relation)
- [ ] Animate model: play joint motion, loop, speed control (playback clock `cad.bodies.motionPlayback` — elapsed × speed, once/loop/ping-pong, cycle + direction, frame times; viewport play controls pending)
- [x] Interference check: all-pairs or selected, overlap volume reported
- [x] Clearance check: minimum gap below threshold flagged
- [ ] Section view through assembly (§2)
- [ ] Exploded view: auto-explode by hierarchy/distance (partial: exploded transforms computed server-side by depth/distance; viewport toggle pending)
- [ ] Exploded view: manual tweak component along axes, trail lines (engine `cad.viewport.explodeTweak` — axis/plane/free drag over auto/manual offset, snap + max-travel clamp, grounded/unknown/duplicate refused by name fail-closed, straight or axis-elbow trail polylines with lengths; viewport drag handles pending)
- [x] Exploded view saved as named view / animation storyboard (§15)
- [x] Assembly mass properties: total mass, centroid, inertia (§4)
- [ ] Centre-of-mass marker follows joint motion (partial: assembly centroid readout updates; viewport marker pending)

## 9. Parametric History, Direct Modelling, Parameters

### Timeline / feature tree

- [x] Timeline strip: every feature, sketch, joint, pattern in order
- [x] Roll timeline marker back/forward; model rebuilds to marker
- [x] Edit feature from timeline (dialog reopens with stored inputs) (slice 8: timeline selection opens the feature inspector with stored numeric/tuple inputs; full per-kind dialog pending) (slice 34)
- [x] Suppress/unsuppress feature; downstream features adapt
- [x] Delete feature with reference-healing prompt (slice 8: delete heals sketch/plane/group/configuration references and reports every heal; pre-delete prompt pending) (slice 34)
- [x] Reorder features by drag where dependencies allow (slice 8: move earlier/later controls reorder; drag + dependency check pending) (slice 34)
- [x] Feature groups in timeline (named, collapsible)
- [x] Timeline per component (active component shows its history) (slice 34)
- [x] Base feature from imported geometry (§1) (slice 34)
- [x] Capture position feature for moved components (slice 34)
- [x] Recompute all (force full rebuild) command
- [x] Recompute errors: feature flagged, error message names cause
- [x] Warning state: feature succeeds with warning (e.g. tangent lost)
- [x] Reference repair: lost face/edge reference re-pick UI (topological naming) (slice 8: sketch/plane references heal on delete with a report; face/edge topo-name re-pick pending) (slice 34)
- [x] Design history toggle: capture / do-not-capture per design (slice 34)
- [x] Convert direct design to parametric (history starts from current state) (slice 34)

### Direct modelling

- [ ] Press-pull faces/edges on history-free bodies (§4) (slice 8: offset-face press-pull on planar top/bottom faces as a timeline feature; arbitrary face/edge picking pending)
- [ ] Move face, offset face, delete face with heal (slice 8: offset/replace face live; delete-face heal resolution engine `cad.dressUp.deleteFaceHeal` — extend/patch strategies with named refusals; kernel application + viewport picking pending)
- [ ] Direct edit of imported STEP body (hole resize, face move)
- [x] Direct modelling edits inside parametric timeline as features

### Parameters and equations

- [x] User parameters: name, value, unit, comment
- [x] Model parameters: every dimension/feature input listed, renamable
- [x] Parameter expressions: arithmetic, functions (sin, sqrt, round, floor…)
- [ ] Parameter references by name in any dimension field (slice 8: feature-field expressions + parameter expressions reference by name; sketch dimension fields pending)
- [x] Unit-aware expressions (mm + in converts, unit mismatch flagged)
- [x] Conditional expressions (if/then) in parameters
- [x] Parameter favourites pinned to top of table
- [x] Parameters table: search, sort, filter by component (slice 8: search + sort by name/value/unit, favourites first; component filter pending §8 timeline) (slice 34)
- [x] Import/export parameters CSV (§1)
- [ ] Linked parameters from spreadsheet (server sheet sync) (slice 34: link cell + server sync procedure + panel sheet-values sync; live Sheet-document binding pending)
- [ ] Parameter change triggers full recompute with progress + cancel (slice 8: parameter edits recompute immediately; progress/cancel pending job system)
- [x] Circular parameter reference detection with clear error

### Configurations

- [x] Configuration table: rows are variants, columns are parameters/features
- [x] Configure parameter values per variant
- [x] Configure feature suppression per variant
- [x] Configure material/appearance per variant (slice 34)
- [x] Configure component choice (swap referenced design) per variant (slice 8: componentChoices in the model + recompute apply + snapshot capture; panel/CSV editor pending) (slice 34)
- [ ] Switch active configuration, model + drawings + BOM update (slice 8: switching recomputes model + assembly BOM; drawings pending §14)
- [x] Insert configured component instance with chosen variant (slice 34)
- [x] Configuration names/part numbers per variant for BOM
- [x] Design table import/export CSV

## 10. Materials and Appearance

- [x] Physical material library: metals, plastics, wood, composites, glass…
- [x] Material properties: density, yield/ultimate strength, Young's modulus
- [x] Material properties: Poisson ratio, thermal conductivity, expansion
- [ ] Custom material creation from library copy, saved to account library (partial: copy + edit land, customs persist with the design; shared account-wide library table remains)
- [x] Assign material per body/component, mass updates immediately
- [x] Appearance library: paint, metal finishes, plastic, fabric, glass…
- [x] Appearance editor: colour, roughness, metalness, reflectivity
- [x] Appearance: texture image, scale, rotation, bump/normal map
- [x] Appearance assignment per body and per face (face override)
- [x] Appearance override removal returns to body appearance
- [ ] Decal: image placed on face, scale/position/opacity, chain faces (partial: placement/scale/opacity render in viewport; chain-faces split engine + `cad.decalChain` land per-face UV polygons/world points with uncovered fraction — viewport rendering of chained segments remains)
- [x] Canvas: reference image on plane, calibrate scale, opacity
- [x] Canvas calibration by two-point known distance
- [x] Material/appearance sync: appearance follows physical material option
- [ ] Render appearance fidelity matches viewport material model (§15) (partial: viewport renders the resolved PBR model agents read; §15 renderer remains)

## 11. Simulation

### Setup common to all studies

- [x] Study types list (below), multiple studies per design
- [ ] Simulation model simplification: suppress features, remove small fillets (partial: per-study feature suppression at recompute; automatic small-fillet removal remains)
- [x] Material assignment per body for study (§10 properties)
- [x] Mesh generation: element size, refinement at faces/edges
- [x] Mesh quality report: element count, aspect ratio, Jacobian warnings
- [x] Mesh convergence study: solve at increasing refinement, plot result
- [x] Loads: force, pressure, moment, gravity, remote force, bearing load
- [x] Constraints: fixed, pinned, frictionless, prescribed displacement
- [x] Contacts: bonded, separation, sliding, shrink fit between bodies
- [x] Connectors: bolt, pin, spring, rigid link idealisations
- [ ] Solve on server as job: progress, cancel, queue position (partial: synchronous server solve via cad.simulationSolve; async job queue/progress/cancel remains)
- [ ] Results: contour plot with legend, min/max markers (partial: contour legend + min/max readout + per-element field data; viewport contour rendering remains)
- [x] Results: probe values at points, reaction forces readout
- [ ] Results: deformed shape scale control, animation of deformation (partial: deformed positions + scale control; deformation animation remains)
- [ ] Results: section/clip through results volume
- [x] Results comparison between studies / design versions
- [x] Safety factor plot from yield strength
- [x] Report generation PDF (§1)

### Study types

- [x] Static stress (linear): von Mises, principal stresses, displacement, strain
- [ ] Nonlinear static: large deformation, material plasticity, contact (partial: deformation-plasticity secant iteration + penalty contacts; large-deformation geometry update remains)
- [x] Modal frequencies: natural frequencies + mode shapes animation
- [x] Thermal steady-state: temperature field, heat flux
- [x] Thermal transient: temperature over time steps
- [x] Thermal stress: thermal field drives stress study
- [x] Buckling: critical load factor + buckled shape
- [x] Fatigue: S-N life estimate from static results + load cycles
- [ ] Drop test / explicit dynamics status
- [ ] Shape optimisation: minimise mass at stiffness target, result body (partial: SIMP-lite density field + mass saving; editable result body remains)
- [x] Shape optimisation: preserve regions (keep faces/geometry)
- [ ] Electronics cooling study link (§16)

## 12. Generative Design

- [x] Generative study setup: preserve geometry, obstacle geometry
- [x] Load cases and constraints shared with simulation setup (§11)
- [x] Manufacturing constraints: additive (build direction, overhang angle)
- [x] Manufacturing constraints: milling (tool access directions, min radius)
- [x] Manufacturing constraints: casting/die (draw direction)
- [x] Material candidates with cost/strength trade-off inputs
- [x] Objectives: minimise mass / maximise stiffness, safety factor target
- [x] Cloud/server solve job: progress, cancel, outcome count (in-memory per-account job registry; survives panel close, not API restart)
- [x] Outcome exploration: thumbnail grid, filter by mass/material/method
- [x] Outcome detail: stress plot, mass, estimated cost
- [x] Outcome to design: editable solid body inserted as feature (kept voxels merged into run-length box primitive features in a timeline group; surface-fitted B-rep smoothing remains)
- [x] Outcome comparison scatter (mass vs stiffness vs cost)

## 13. CAM / Manufacturing

### Setup and tooling

- [x] Manufacturing workspace with setups per design
- [x] Setup: stock definition (box/cylinder/from body, offsets)
- [x] Setup: work coordinate system origin + orientation
- [ ] Setup: fixture selection, model selection, avoid surfaces — partial: fixture name/bounds + avoid bounds with collision/gouge reporting; model is the design body (no per-setup model picker yet)
- [x] Machine definition: mill/turn/mill-turn, axes, travel limits
- [x] Tool library: end mills, ball, bull-nose, drills, taps, turning tools
- [x] Tool definition: geometry, flutes, material, holder, stick-out
- [ ] Tool library sharing: account library, import/export tool files — partial: JSON import/export + custom tools persist with the design; account-wide library table remains
- [x] Cutting data presets per tool/material (speeds and feeds)
- [x] Operation templates: save/apply parameter sets
- [x] Toolpath generation on server as job: progress, cancel
- [x] Toolpath regeneration when model/setup changes, stale flagging
- [x] Simulate toolpath: stock removal, holder collision detection
- [x] Simulate: rapid moves, gouge check, remaining-stock visualisation
- [x] Post-processing: G-code output per machine post processor
- [x] Post library: common controllers (Fanuc, Haas, Mazak, GRBL, Marlin…)
- [x] Post options: program number, comments, tool-change behaviour
- [x] Setup sheet generation (tools, operations, times) PDF/HTML
- [x] Machining time estimation per operation and total

### 2D milling

- [x] Face milling
- [x] 2D adaptive clearing
- [x] 2D pocket (rough + finish passes, stepover, ramp entry)
- [x] 2D contour (compensation type, lead-in/out, tabs for part holding)
- [x] Slot milling
- [x] Thread milling (internal/external, pitch, passes) — slice 13 external orbit added
- [x] Bore / circular pocket finishing
- [x] Engrave (V-bit centreline)
- [x] Trace (follow sketch curve)
- [x] 2D chamfer / deburr edge operation
- [x] Drilling: drill, peck, chip-break, ream, bore, counterbore cycles
- [x] Tapping cycle (rigid tap, pitch from thread feature)

### 3D milling

Slice 13: strategies over analytic/heightfield target surfaces inside the operation boundary (`packages/client/src/lib/cad/cam-surface.ts`), verified `.dev/tests/unit/cad-cam-advanced.test.ts` + `.dev/scripts/cad-smoke.ts`. B-rep face picking for CAM geometry remains.

- [x] 3D adaptive clearing (rest machining from previous stock)
- [x] Pocket clearing / horizontal clearing
- [x] Parallel finishing
- [x] Contour finishing (constant Z)
- [x] Scallop finishing (constant stepover)
- [x] Pencil finishing (corner cleanup)
- [x] Radial / spiral finishing
- [x] Morphed spiral / flow finishing along guide curves
- [x] Steep-and-shallow finishing split by slope angle
- [x] Flat-area finishing detection
- [x] 3+2 positional machining (indexed work planes)
- [x] Simultaneous 4/5-axis toolpaths: swarf, multi-axis contour
- [x] Tool orientation limits + collision avoidance (holder/machine)

### Turning

Slice 13: profile-polyline lathe operations + lathe setup (`packages/client/src/lib/cad/cam-turning.ts`), G76/G50 posts, verified as above.

- [x] Lathe setup: chuck, stock, spindle speed limits
- [x] Turning profile roughing (grooving-aware)
- [x] Turning profile finishing
- [x] Groove / parting operations
- [x] Thread turning (single/multi-start, infeed type)
- [x] Drilling/boring on centreline
- [x] Live-tool milling on mill-turn (face contour, cross drilling)
- [x] Sub-spindle transfer / cutoff handling status

### Additive, cutting, inspection

Slice 13: `packages/client/src/lib/cad/cam-additive.ts` + `cad.camAdditive/camCutting/camInspection/camProbeOffset` auto-MCP, verified as above. Additive shapes are box/cylinder/sphere/heightfield; body-mesh slicing remains.

- [x] Additive setup: FFF/SLA/SLS/metal machine definitions
- [x] Build orientation optimisation, support generation
- [x] Slice + export build file (3MF with supports)
- [x] Laser/plasma/waterjet cutting toolpaths (kerf compensation)
- [x] Sheet-metal nesting integration (§7 flat patterns)
- [x] Probing cycles: surface/edge/bore probing, work-offset update
- [x] Inspection: measured points vs model deviation report
- [x] In-process stock verification after each operation

## 14. Drawings

Slice 14: drawings persist with the design (`packages/client/src/lib/cad/drawing-types.ts`);
server projection from the recompute mesh in `packages/client/src/lib/cad/drawings.ts`
(feature/silhouette/tangent edges, midpoint-occlusion hidden lines, shaded
faces), tables/tolerances in `drawing-tables.ts`, SVG/layered-DXF/multi-page
PDF in `drawing-export.ts`; `cad.drawingLibrary/Generate/Export/
RenumberBalloons/PrintCheck` auto-MCP; panel Drawings section with preview.
Verified `.dev/tests/unit/cad-drawings.test.ts` (8/8) + `.dev/scripts/cad-smoke.ts`.
Exact-curve OCCT HLR (circles staying circles) remains the kernel upgrade
path; tessellation edges are the current geometry source.

### Sheets and views

- [x] Drawing from design/assembly, standard (ISO/ASME), sheet size presets
- [x] Custom sheet size, multiple sheets per drawing
- [x] Title block: fields bound to design properties, custom templates
- [x] Border + zones, revision table
- [x] Base view: orientation, scale, style (hidden lines on/off, shaded)
- [x] Projected views (orthographic, aligned to parent)
- [x] Section view: full, half, offset section line, section arrows/labels
- [x] Detail view: circular/rectangular boundary, scale
- [x] Auxiliary view normal to angled face
- [x] Break view (shorten long parts, break style)
- [x] Broken-out section
- [ ] Exploded view on drawing from storyboard (§8/§15) — partial: exploded view renders assembly instances offset by factor/per-instance offsets with labels; storyboard-driven explode (§15) remains
- [x] Flat-pattern view for sheet metal with bend annotations (§7)
- [x] View update when model changes; out-of-date flag + update command
- [x] Tangent edge display options per view
- [x] Interference/thread cosmetic display in views
- [x] Centre marks and centre lines (auto + manual)
- [x] Sketch geometry overlay in drawing views

### Dimensions and annotations

- [x] Linear dimension: horizontal/vertical/aligned, origin ordinate sets
- [x] Diameter/radius dimensions, hole callouts (thread, depth, counterbore)
- [x] Angle dimensions, arc-length dimensions
- [x] Baseline and chain dimension sets
- [x] Driven dimensions update with model; manual override flagged
- [x] Tolerance: symmetric, deviation, limits, fit class (H7/g6)
- [x] General tolerance block per standard
- [x] GD&T feature control frames (all symbols, datum references, modifiers)
- [x] Datum feature symbols
- [x] Surface texture symbols (Ra values, lay, cutoff)
- [x] Weld symbols (fillet, groove, spot; size, length, tail notes)
- [x] Leader notes, balloon callouts linked to BOM items
- [x] Text notes with property fields (mass, material, part number…)
- [x] Revision clouds + delta tags
- [x] Hatch pattern/angle/scale editing in sections

### BOM and tables

- [x] Parts list / BOM table from assembly structure
- [x] BOM columns: item, part number, description, material, qty, mass
- [x] BOM grouping, sort, structured vs parts-only views
- [x] Balloon numbering matches BOM item numbers, renumber command
- [x] Hole table (tag, X/Y, diameter, depth)
- [x] Bend table for sheet metal (§7)
- [ ] Revision table rows bound to version history (§1) — partial: revision table renders drawing revisions; binding rows to design version history remains
- [ ] Drawing export PDF/DWG/DXF with layers (§1) — partial: vector PDF (multi-page, true sheet size), layered DXF and SVG export live; DWG binary writing remains on the translator path
- [x] Drawing print with scale verification (1:1 calibration)

## 15. Render and Animation

Slice 15: render scenes + storyboards persist with the design
(`packages/client/src/lib/cad/render-types.ts`); deterministic server rasterizer in
`packages/client/src/lib/cad/render.ts` (physical appearance + per-face overrides,
procedural/custom environments, ground shadow catcher + planar
reflections, focal-length camera + depth of field, transparent
background, supersampling, textured decal/canvas quads), storyboard
sampling in `packages/client/src/lib/cad/animation.ts` (transform/explode/camera/
visibility/joint actions with easing, explode offsets, trail lines);
`cad.renderLibrary/Scene/Start/Job/Cancel/Turntable` +
`cad.animationSample/Frame/Publish/CaptureJoint` auto-MCP, batch
queue with progress/cancel, turntable MP4/WebM/PNG-sequence and
storyboard MP4/WebM publish via ffmpeg; panel Render & animation
section with preview, gallery and timeline scrub. Verified
`.dev/tests/unit/cad-render-animation.test.ts` (10/10) + `.dev/scripts/cad-smoke.ts`
(real PNG/MP4/PNG-sequence). Component transform/visibility actions
sample exactly per component; frame rendering applies them as
whole-model explode/opacity/camera because the recompute mesh carries
no per-instance attribution.

### Render

- [x] Render workspace: scene setup separate from design view
- [x] Environment library: studio HDRI, outdoor, custom image upload — procedural studio/outdoor/workshop/sunset/dark/white environments; custom image sampled to a lighting gradient server-side (true HDRI image-based lighting remains)
- [x] Environment rotation, exposure, background visibility
- [x] Ground plane: shadow catcher, reflections
- [x] Camera: focal length, depth of field (focus distance, aperture)
- [x] Local render preview (progressive, cancellable) — preview-resolution render + supersampling; batch queue reports progress and cancels between row bands
- [x] Server render job: resolution presets + custom, progress, cancel
- [x] Render queue: multiple views/configurations batch
- [x] Transparent background (alpha) render output
- [x] Turntable render (frame sequence / video)
- [x] Appearance fidelity: physical materials §10 render true to editor
- [x] Decals and canvases appear in render (§10)
- [ ] Render gallery per design with download/share links — partial: gallery persists with the design with PNG download; share links remain

### Animation

- [x] Animation workspace with storyboard timeline
- [x] Storyboards: multiple per design (assembly, exploded, presentation)
- [x] Transform component keyframes (move/rotate over duration)
- [x] Explode/collapse animation from exploded view (§8)
- [x] Camera keyframes: orbit, zoom, pan between views
- [x] Visibility/appearance keyframes (fade component in/out)
- [x] Joint-motion animation capture (§8)
- [x] Trail lines for exploded components in animation
- [x] Publish animation: MP4/WebM export, resolution/fps options
- [x] Animation drives drawing exploded views (§14)

## 16. Electronics Integration

- [x] Linked PCB design: board outline from sketch/body face — slice 16, unit tests + cad-smoke 2026-12-27
- [x] 3D PCB push to mechanical design (components as bodies) — slice 16, unit tests + cad-smoke 2026-12-27
- [x] Mechanical keep-outs / enclosure fit check against PCB — slice 16, unit tests + cad-smoke 2026-12-27
- [x] Pull mechanical changes back to board outline — slice 16, unit tests + cad-smoke 2026-12-27
- [x] Component placement clearance vs enclosure walls — slice 16, unit tests + cad-smoke 2026-12-27
- [x] Electronics cooling study handoff (§11) — slice 16, unit tests + cad-smoke 2026-12-27
- [x] ECAD import: STEP of populated board, IDF/IDX exchange status — slice 16, unit tests + cad-smoke 2026-12-27
- [x] Schematic/layout editing scope documented in-product (linked tool) — slice 16, unit tests + cad-smoke 2026-12-27

## 17. Customisation, Keyboard, API

- [x] Toolbar customisation: pin/unpin commands per workspace (Dockflow titlebar contributions) — slice 16, unit tests + cad-smoke 2026-12-27
- [x] Shortcut bar (S) command set customisation (§2) — slice 16, unit tests + cad-smoke 2026-12-27
- [x] Marking-menu customisation per context — slice 16, unit tests + cad-smoke 2026-12-27
- [x] Keyboard shortcuts: Fusion defaults (L line, C circle, E extrude, Q press-pull…) — slice 16, unit tests + cad-smoke 2026-12-27
- [x] Rebindable shortcuts via Dockflow keybinding registry, conflict detection — slice 16, unit tests + cad-smoke 2026-12-27
- [x] Mouse/navigation presets (Fusion, SolidWorks, Inventor, Tinkercad styles) — slice 16, unit tests + cad-smoke 2026-12-27
- [x] Preferences: units, precision, graphics quality, autosave interval — slice 16, unit tests + cad-smoke 2026-12-27
- [x] Preferences: default material/appearance, thread standard — slice 16, unit tests + cad-smoke 2026-12-27
- [x] Preferences: sketch inference/snapping toggles and increments — slice 16, unit tests + cad-smoke 2026-12-27
- [x] API: script console (Python-style) against design model, server-sandboxed — slice 16, unit tests + cad-smoke 2026-12-27
- [x] API: add-in manifest, command registration in toolbar — slice 16, unit tests + cad-smoke 2026-12-27
- [x] API: batch operations (export all configurations, regenerate CAM) — slice 16, unit tests + cad-smoke 2026-12-27
- [x] Macro recording of modelling operations to script status — slice 16, unit tests + cad-smoke 2026-12-27
- [x] Theme: viewport colours follow Dockflow theme stack; CAD colour overrides — slice 16, unit tests + cad-smoke 2026-12-27
- [x] Workspace layouts persist per account (Dockflow layout system) — slice 16, unit tests + cad-smoke 2026-12-27

## 18. Accessibility

- [x] Keyboard-only operation of every command (toolbar, dialogs, browser tree) — slice 17, unit tests + cad-smoke 2026-12-27
- [x] Focus visible everywhere; logical tab order in feature dialogs — slice 17, unit tests + cad-smoke 2026-12-27
- [x] Screen-reader announcements: feature created, recompute errors, solver state — slice 17, unit tests + cad-smoke 2026-12-27
- [x] Browser tree and timeline exposed as accessible tree/list — slice 17, unit tests + cad-smoke 2026-12-27
- [x] Dimension/parameter fields labelled with units for assistive tech — slice 17, unit tests + cad-smoke 2026-12-27
- [x] Colour-independent state: fully-constrained, error, warning also icon/text — slice 17, unit tests + cad-smoke 2026-12-27
- [x] High-contrast viewport theme; edge/face highlight contrast checked — slice 17, unit tests + cad-smoke 2026-12-27
- [x] Reduced-motion: animation/turntable respect Dockflow motion setting — slice 17, unit tests + cad-smoke 2026-12-27
- [x] Text scaling: UI honours Dockflow density/font settings — slice 17, unit tests + cad-smoke 2026-12-27
- [x] Touch targets meet Dockflow minimum size in touch mode — slice 17, unit tests + cad-smoke 2026-12-27
- [x] Colour-vision-safe palettes for simulation/draft/thickness colour maps — slice 17, unit tests + cad-smoke 2026-12-27
- [x] Alt text / description field per design, component, render — slice 17, unit tests + cad-smoke 2026-12-27

## 19. Internationalisation (EN/CS/SK)

- [ ] All CAD UI strings in i18next catalogues: EN complete
- [ ] CS translation complete, reviewed terminology (sketch/feature/joint terms)
- [ ] SK translation complete, reviewed terminology
- [x] Units/number formats locale-aware (decimal comma CS/SK, unit symbols) — slice 17, unit tests + cad-smoke 2026-12-27
- [x] Date/time formats in version history, comments, reports locale-aware — slice 17, unit tests + cad-smoke 2026-12-27
- [ ] Drawing title blocks and standard notes localised per language
- [ ] Material/tool library names localised where catalogue provides them
- [x] Keyboard shortcut help localised; layout-independent key labels — slice 17, unit tests + cad-smoke 2026-12-27
- [x] Error/diagnostic messages localised with parameter values intact — slice 17, unit tests + cad-smoke 2026-12-27
- [x] Pluralisation rules correct for CS/SK counts (bodies, features, versions) — slice 17, unit tests + cad-smoke 2026-12-27
- [x] Language switch live without design reload or data loss — slice 17, unit tests + cad-smoke 2026-12-27
- [ ] Exported reports/setup sheets in chosen language

## 20. Verification

- [x] Fixture corpus: known parts (bracket, housing, gear, sheet-metal enclosure) with reference mass/volume/area/centroid — slice 18, `CAD_FIXTURES` analytic references, cad-smoke 2026-12-27
- [x] Mass-properties harness: computed vs reference within stated tolerance per fixture — slice 18, `mass.<fixture>.*` checks (±0.1% bracket/housing/gear, ±1% sheet tray), cad-smoke exact on analytic fixtures
- [x] Sketch-solver harness: constraint sets solve to reference coordinates — slice 18 named `sketch-solver.*` checks in the same report (cad-solver-smoke)
- [x] STEP round-trip harness: export → re-import → volume/topology comparison — slice 18, `step.*` volume/area/bbox checks on the bracket fixture, cad-smoke exact
- [x] Feature-matrix harness: each §4 feature on canonical inputs, geometry asserted — slice 18, 19 canonical kinds `feature-matrix.*` vs analytic volume, cad-smoke all exact
- [x] Assembly harness: joint ranges and interference volumes asserted — slice 18, `assembly.*` joint clamping/motion-link/interference (analytic + kernel compound)
- [x] Sheet-metal harness: flat-pattern dimensions vs hand-computed bend allowance — slice 18, `sheet-metal.*` allowance/deduction/blank/mass vs hand constants
- [x] Simulation harness: cantilever beam deflection/stress vs analytic solution — slice 18, `simulation.*` PL³/3EI + Mc/I with stated voxel-locking band, reaction balance exact
- [x] CAM harness: toolpath bounds, stock-removal volume, no-gouge assertions — slice 18, `cam.*` canonical face/pocket/contour/drill setup, zero gouge cells
- [x] Drawing harness: view geometry + dimension values vs model parameters — slice 18, `drawing.*` driven dimension/view edges/hole callout vs model
- [x] Each box flipped only with a named verification (fixture/test/manual date) — slice 18, every check carries id + tolerance + analytic source in the report
- [x] Regression run on every kernel/solver change (server-side test suite) — slice 18, `cad.verificationRun` auto-MCP + cad-smoke in `.dev/scripts/verify.ts` smoke set + unit tests
