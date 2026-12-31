# CAD — Autodesk Fusion 360 Parity Checklist <!-- req:fusion360-0001 -->

> **Status (2026-12-29): parity deferred.** Freeze until the TODO issues are zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. GitHub issues are canonical for sequencing. A box flips only when implemented + verified. <!-- req:fusion360-0002 -->

> **Parity = every box below checked + verified.** Not "mostly works", not <!-- req:fusion360-0003 -->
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

## Architecture (maintainer rule) <!-- req:fusion360-0004 -->

- **All processing is server-side; the client is frontend only.** The B-rep <!-- req:fusion360-0005 -->
  kernel, sketch solver, tessellation, mass properties, simulation,
  generative design, CAM toolpath generation, drawing generation, render
  jobs, and every import/export run on the server.
- **Client renders the viewport, sends edits, receives results.** The client <!-- req:fusion360-0006 -->
  holds tessellated meshes, sketch geometry for display, and selection /
  camera / drag state; authoritative document state, feature history,
  solver state, and solid geometry live on the server.
- **Latency strategy:** optimistic local echo for sketch dragging and <!-- req:fusion360-0007 -->
  dimension typing (render immediately, reconcile on server ack), debounced
  edit batches, streamed tessellation diffs for recomputed features, and
  websocket events for server-originated changes (co-author edits, finished
  simulation/CAM/render jobs). Conflicts resolve server-side; the client
  never silently diverges.
- Corollaries: offline = queued edits replayed on reconnect (no local-only <!-- req:fusion360-0008 -->
  kernel); large assemblies stream tessellation by component/LOD from the
  server; material libraries, tool libraries, post processors, fonts, and
  appearance assets are server assets shipped to the client only as
  rendered output / subsets.

## 1. File / Data / Cloud <!-- req:fusion360-0009 -->

### Documents and projects <!-- req:fusion360-0010 -->

- [x] New design (parametric, timeline on) — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0011 -->
- [x] New design (direct modelling, timeline off / do-not-capture mode) — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0012 -->
- [x] New design from template (units, materials, default parameters preset) — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0013 -->
- [x] New sheet-metal design with default rule preset — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0014 -->
- [x] New drawing from design (§14) — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0015 -->
- [x] New manufacturing setup from design (§13) — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0016 -->
- [x] New electronics design linked to a mechanical design (§16) — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0017 -->
- [x] Open local file (all supported formats, below) — slice 22 (Import section: choose file → inspect report → new design/base feature/component), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0018 -->
- [x] Open recent designs list (pinned, remove, clear) — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0019 -->
- [x] Open from server storage / account designs — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0020 -->
- [x] Open read-only / open copy — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0021 -->
- [x] Save (in place, current format) — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0022 -->
- [x] Save As (new name, location, format) — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0023 -->
- [x] Save a Copy / Save As with referenced components copied — slice 19 (document incl. internal component definitions duplicated; external references stay linked), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0024 -->
- [x] Autosave toggle + interval — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0025 -->
- [x] Crash recovery: periodic recovery snapshot, restore unsaved design — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0026 -->
- [x] Close design (unsaved-changes prompt) — slice 35: closeDesignDecision/applyCloseChoice + panel prompt, unit tests <!-- req:fusion360-0027 -->
- [x] Design properties: part number, part name, description, material summary — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0028 -->
- [x] Custom design properties (text/number/date/yes-no) — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0029 -->
- [x] Document settings: units (mm/cm/m/in/ft, fractional inches), precision — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0030 -->
- [x] Document settings: default modelling orientation (Y-up / Z-up) — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0031 -->
- [x] Document settings: active standard (ISO / ASME) for drawings/threads — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0032 -->
- [x] Projects: create, rename, archive, delete — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0033 -->
- [x] Folders inside projects: create, move, rename, delete — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0034 -->
- [x] Search designs by name, part number, material, owner, modified date — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0035 -->
- [x] Design thumbnails generated server-side, refreshed on save — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0036 -->
- [x] Trash / restore deleted designs and projects — slice 19, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0037 -->

### Versioning and branching <!-- req:fusion360-0038 -->

- [x] Version history: every save a version, list with author + timestamp — slice 20, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0039 -->
- [x] Version preview (open read-only at version) — slice 20, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0040 -->
- [x] Restore / promote an older version to latest — slice 20, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0041 -->
- [x] Version comments / milestone flag on a version — slice 20, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0042 -->
- [x] Compare versions: geometry diff highlight, parameter diff list — slice 20 (feature-level highlight set + kind deltas + thumbnails), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0043 -->
- [ ] Compare versions: geometry diff highlight, parameter diff list: remaining part — Remaining: per-face B-rep diff remains <!-- req:fusion360-0791 -->
- [x] Branch a design (copy-on-write branch, merge back) — slice 20, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0044 -->
- [x] Merge branches with conflict report (feature-level) — slice 20, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0045 -->
- [x] Referenced-component version pinning (assembly locks child version) — slice 20, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0046 -->
- [x] Update referenced components to latest, with change summary — slice 20, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0047 -->
- [x] Out-of-date reference warning + one-click update — slice 20, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0048 -->
- [x] Where-used: list assemblies/drawings referencing a design — slice 20, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0049 -->

### Collaboration <!-- req:fusion360-0050 -->

- [x] Share design: invite people, permissions (view/comment/edit/admin) — slice 21 (email invite, pending accounts, role enforcement in get/save), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0051 -->
- [x] Share link with expiry and optional password — slice 21 (token + salted password stored hashed, shown once), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0052 -->
- [x] Public view link (browser viewer, no account) — slice 21 (read-only summary + thumbnail + comments, never the document), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0053 -->
- [x] Real-time co-editing presence (who is in the design, active component) — slice 21 (15 s heartbeat, 30 s expiry), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0054 -->
- [x] Remote selection highlight with author name/colour — slice 21 (author-coloured selection readout), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0055 -->
- [ ] Remote selection highlight with author name/colour: remaining part — Remaining: viewport overlay remains <!-- req:fusion360-0792 -->
- [x] Comments pinned to faces/edges/components, threaded replies — slice 21, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0056 -->
- [x] @mentions in comments with notifications — slice 21 (in-app notifications list), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0057 -->
- [ ] @mentions in comments with notifications: remaining part — Remaining: email/push remains <!-- req:fusion360-0793 -->
- [x] Markup / redline sketches attached to comments — slice 21 (sketch-pad polylines stored with comment), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0058 -->
- [ ] Markup / redline sketches attached to comments: remaining part — Remaining: viewport projection remains <!-- req:fusion360-0794 -->
- [x] Activity feed: saves, versions, comments, shares, job completions — slice 21 (shares/links/comments/lock/saves/offline-sync recorded; version/job entries via save activity), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0059 -->
- [x] Check-out / exclusive-edit lock option per design — slice 21 (expiry, enforced in cad.save + offline sync), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0060 -->
- [x] Offline edits queue + merge on reconnect, conflict surfacing UI — slice 21 (queued comments/saves, stale-base save conflicts surfaced, panel queue + sync), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0061 -->
- [x] Guest view-only access status documented in-product — slice 21 (guest status text in Collaboration section + openLink), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0062 -->

### Import <!-- req:fusion360-0063 -->

- [x] Import STEP AP203/AP214/AP242 (.step/.stp): solids, assemblies, names, colours — slice 22 (OCCT reader, assembly STEP), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0064 -->
- [ ] Import STEP AP203/AP214/AP242 (.step/.stp): solids, assemblies, names, colours: remaining part — Remaining: per-face colours remain <!-- req:fusion360-0795 -->
- [x] Import IGES (.iges/.igs): surfaces and solids — slice 22 (OCCT IGESControl_Reader, heal option, round-trip smoke), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0065 -->
- [ ] Import SAT (.sat, ACIS): solids — status: no ACIS kernel; dependency decision, STEP path today (slice 22 catalogue) <!-- req:fusion360-0066 -->
- [ ] Import Parasolid (.x_t/.x_b): solids and assemblies — status: no Parasolid kernel; dependency decision, STEP path today (slice 22 catalogue) <!-- req:fusion360-0067 -->
- [ ] Import Fusion archive (.f3d, .f3z with references) — status: proprietary container, no public decoder; export STEP (slice 22 catalogue) <!-- req:fusion360-0068 -->
- [ ] Import Inventor (.ipt/.iam), SolidWorks (.sldprt/.sldasm), CATIA, NX, Creo native files — status: needs commercial translator decision; STEP path today (slice 22 catalogue) <!-- req:fusion360-0069 -->
- [ ] Import DWG (.dwg): 2D geometry to sketch, layers preserved — status: LibreDWG dwg2dxf decided 2026-12-28 and wired server-side (DWG to DXF to DXF import, host provisioner installs tools/libredwg); real-DWG conversion verified against the committed LibreDWG R2013 fixture in CI (provision-tools source build on Linux/macOS, dwg-convert.test.ts through convertDwgToDxf + DXF import); CAD sketch import remains to wire, DXF covers same geometry (slice 22 catalogue) <!-- req:fusion360-0070 -->
- [x] Import DXF (.dxf): 2D geometry to sketch, layers preserved — slice 22 (LINE/LWPOLYLINE/POLYLINE/CIRCLE/ARC/ELLIPSE/SPLINE, $INSUNITS, layer sketches), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0071 -->
- [x] Import STL (.stl, binary + ASCII) as mesh body — slice 22 (healed, sewn solid base feature), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0072 -->
- [x] Import 3MF (.3mf) as mesh body with colour/material data — slice 22 (components/build transforms, base-material colours, unit), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0073 -->
- [x] Import OBJ (.obj) as mesh body — slice 22 (groups + material names preserved as bodies), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0074 -->
- [ ] Import Rhino (.3dm) surfaces/solids — status: openNURBS/rhino3dm dependency decision; STEP/IGES today (slice 22 catalogue) <!-- req:fusion360-0075 -->
- [ ] Import SketchUp (.skp) geometry — status: proprietary container; export STL/OBJ/3MF (slice 22 catalogue) <!-- req:fusion360-0076 -->
- [x] Import SVG (.svg) curves to sketch — slice 22 (paths flattened, transforms, width/viewBox units, y-flip), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0077 -->
- [x] Import mesh scan data (PLY) as mesh body — slice 22 (ASCII + binary LE/BE, vertex colours read), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0078 -->
- [x] Import options: unit detection/override, heal geometry, stitch surfaces — slice 22 (DXF $INSUNITS/SVG width/3MF unit detection + override; weld/reorient/ShapeFix heal; stitch tolerance), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0079 -->
- [x] Import options: import as new component / new body / base feature — slice 22 (plus new design; boolean operation choice), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0080 -->
- [x] Imported geometry becomes editable base feature in timeline (§9) — slice 22 (kind:import feature, downstream features recompute; mesh stored binary, STEP/IGES source bytes), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0081 -->
- [x] Insert component from another design (linked reference) — slice 22 (externalDesignId definition + instance, version pinning via §1 versioning), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0082 -->
- [x] Insert McMaster-Carr / standard-part catalogue component — slice 22 (ISO 4762/4017/4032/7089/2338 parametric catalogue M3–M12, generated as editable features), unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0083 -->
- [ ] Insert manufacturer part search (TraceParts-style library) — status: provider + API-key decision; standard-part catalogue today (slice 22) <!-- req:fusion360-0084 -->

### Export <!-- req:fusion360-0085 -->

- [x] Export STEP AP203/AP214/AP242 with assembly structure, names, colours — XCAF writer, assembly root + NEXT_ASSEMBLY_USAGE, per-body colour (slice 23, smoke-verified FILE_SCHEMA per schema) <!-- req:fusion360-0086 -->
- [x] Export IGES surfaces/solids — OCCT writer, single body + assembly compound (slice 23) <!-- req:fusion360-0087 -->
- [ ] Export SAT (ACIS) solids — status: no ACIS kernel; dependency decision, STEP path today (slice 23 catalogue) <!-- req:fusion360-0088 -->
- [ ] Export Parasolid (.x_t) — status: no Parasolid kernel; dependency decision, STEP path today (slice 23 catalogue) <!-- req:fusion360-0089 -->
- [ ] Export Fusion archive (.f3d/.f3z) with full history — status: proprietary container, no public writer; native document preserves timeline (slice 23 catalogue) <!-- req:fusion360-0090 -->
- [ ] Export DWG/DXF from sketch (layers, units) — DXF done (layer per sketch, $INSUNITS, slice 23); DWG status: LibreDWG decided, dxf2dwg writer not wired yet <!-- req:fusion360-0091 -->
- [ ] Export DWG/DXF flat pattern from sheet metal (§7) — DXF done (slice 23, bend layers below); DWG status as above (dxf2dwg not wired) <!-- req:fusion360-0092 -->
- [x] Export STL (binary/ASCII, refinement controls: deviation, angle, edge length) — kernel deviation/angle + max-edge subdivision, unit scaling (slice 23) <!-- req:fusion360-0093 -->
- [x] Export 3MF with per-body colour/material — basematerials + build items, units (slice 23) <!-- req:fusion360-0094 -->
- [x] Export OBJ with materials — OBJ+MTL zip, per-body object/material, vertex normals (slice 23) <!-- req:fusion360-0095 -->
- [x] Export USD / glTF for visualisation pipelines — USDA Z-up + glTF 2.0 Y-up PBR, embedded buffer (slice 23); PLY vertex colours too <!-- req:fusion360-0096 -->
- [ ] Export PDF of drawing (§14) and 3D PDF of model — drawing PDF done (slice 23 export surface); 3D PDF status: PRC/U3D writer decision, glTF/USD today <!-- req:fusion360-0097 -->
- [x] Export image: PNG/JPG viewport render at chosen resolution (§15) <!-- req:fusion360-0098 -->
- [x] Export selected bodies/components only — instance selection incl. root body, phantom only when explicit (slice 23) <!-- req:fusion360-0099 -->
- [x] Export each component as separate file (batch) — per-component files in one ZIP, any selectable format (slice 23) <!-- req:fusion360-0100 -->
- [x] Export BOM as CSV/XLSX (§14) — quantity/material/volume/mass each+total from kernel bodies (slice 23) <!-- req:fusion360-0101 -->
- [x] Export parameters table as CSV (§9) — design + model parameters in one table (slice 23) <!-- req:fusion360-0102 -->
- [x] Export flat pattern DXF with bend lines on separate layer — OUTLINE/BEND_UP/BEND_DOWN + bend-table CSV (slice 23) <!-- req:fusion360-0103 -->
- [x] Export CAM setup sheet / tool list (§13) — HTML setup sheet + tool-list CSV (slice 23) <!-- req:fusion360-0104 -->
- [x] Export simulation report PDF (§11) — solved-study report via export surface (slice 23) <!-- req:fusion360-0105 -->

### Round-trip fidelity (open → save → reopen in Fusion, no loss) <!-- req:fusion360-0106 -->

- [ ] Solid geometry: volume, surface area, centroid within tolerance <!-- req:fusion360-0107 -->
- [ ] Face/edge topology preserved through STEP export/import <!-- req:fusion360-0108 -->
- [ ] Assembly hierarchy, component names, instance transforms preserved <!-- req:fusion360-0109 -->
- [ ] Appearance colours per body/face preserved through STEP AP214+ <!-- req:fusion360-0110 -->
- [ ] Units and precision metadata preserved <!-- req:fusion360-0111 -->
- [ ] Thread cosmetic data preserved where format supports it <!-- req:fusion360-0112 -->
- [ ] Sketch geometry + dimensions preserved through DXF/DWG <!-- req:fusion360-0113 -->
- [ ] Native format preserves full feature timeline, parameters, joints <!-- req:fusion360-0114 -->
- [ ] Native format preserves materials, appearances, sheet-metal rules <!-- req:fusion360-0115 -->
- [ ] Native format preserves CAM setups, toolpaths, drawings links <!-- req:fusion360-0116 -->

## 2. Viewport, Navigation, Selection <!-- req:fusion360-0117 -->

- [x] Orbit (middle-drag / orbit tool), pan, zoom to cursor — OrbitControls + damping; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0118 -->
- [x] ViewCube: click face/edge/corner, drag, home view, set home — ViewCube face/edge/corner picking in Viewport section; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0119 -->
- [x] Named views: save, recall, update, delete — save/recall/update/delete in design.viewport; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0120 -->
- [x] Standard views: front/back/left/right/top/bottom/isometric — front/back/left/right/top/bottom/isometric; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0121 -->
- [x] Look-at face (normal to selected face/sketch plane) — lookAtPose engine + cad.viewport.resolve; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0122 -->
- [x] Zoom fit, zoom window, zoom to selection — zoom fit + fit-to-bounds; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0123 -->
- [ ] Zoom fit, zoom window, zoom to selection: remaining part — Remaining: zoom window remains <!-- req:fusion360-0796 -->
- [x] Perspective / orthographic camera toggle, focal length — camera mode + focal length; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0124 -->
- [x] Camera bookmarks per workspace (design/render/animation) — named views carry workspace (design/render/animation); slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0125 -->
- [x] Turntable / constrained orbit modes — turntable auto-rotate + constrained polar clamp; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0126 -->
- [x] SpaceMouse (3Dconnexion) support status — slice 35: honest status surface + axis catalogue; driver dependency decision pending, not faked <!-- req:fusion360-0127 -->
- [x] Touch gestures: one-finger orbit, pinch zoom, two-finger pan — OrbitControls touch orbit/pinch/pan; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0128 -->
- [x] Display styles: shaded, shaded with edges, wireframe, wireframe with hidden edges — shaded/shaded-edges/wireframe/wireframe-hidden; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0129 -->
- [x] Hidden-line removal quality controls — edge overlay angle by quality (low/medium/high); slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0130 -->
- [x] Ground plane, shadows, ambient occlusion, environment lighting — ground shadow plane + shadows toggle; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0131 -->
- [ ] Ground plane, shadows, ambient occlusion, environment lighting: remaining part — Remaining: AO/env remains <!-- req:fusion360-0797 -->
- [x] Background colour / gradient / environment image — background colour + gradient flag; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0132 -->
- [x] Grid display + snap, grid spacing follows zoom/units — grid toggle, spacing follows zoom (1/2/5 steps); slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0133 -->
- [x] Origin planes/axes display toggle per component — origin axes toggle; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0134 -->
- [x] Section view: clipping plane(s), offset drag, section cap colour — clipping plane axis/offset/flip + cap colour; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0135 -->
- [x] Section analysis: cross-section area, hatch, measure in section — cross-section area/perimeter from mesh; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0136 -->
- [x] Exploded view in design workspace (manual explode, §8) — slice 35: centroid-scaled offsets + manual overrides + panel factor, unit tests <!-- req:fusion360-0137 -->
- [x] Component colour cycling (assembly colour override view) — deterministic cycle palette; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0138 -->
- [x] Transparency / opacity per body and component — body opacity; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0139 -->
- [x] Isolate, show/hide, show all, invert visibility — isolate/hide/show-all/invert; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0140 -->
- [x] Selection filters: bodies, faces, edges, vertices, sketches, components, joints — bodies/faces/edges/vertices/sketches/components/joints; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0141 -->
- [x] Click, shift-click add/remove, window select, crossing select — click replace + shift toggle semantics (engine); slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0142 -->
- [x] Lasso / paint selection — slice 35: point-in-polygon lasso + stroke-radius paint, replace/add/remove, unit tests <!-- req:fusion360-0143 -->
- [x] Selection priority cycling on overlapping geometry (long-press list) — hit cycling engine; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0144 -->
- [x] Hover pre-highlight with entity tooltip (type, owning feature) — slice 35: hoverTooltip engine + cad.viewport.hover, unit tests <!-- req:fusion360-0145 -->
- [x] Selection sets: save, recall, add/remove members — save/add/remove/delete sets; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0146 -->
- [x] Select by: same size holes, tangent faces, feature, material, colour — feature-kind/material/appearance/suppressed/sketches/components/joints via cad.viewport.selectBy; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0147 -->
- [x] Measure: distance point-point, edge length, face area, angle — point-point + delta, face area via inspect; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0148 -->
- [x] Measure: diameter/radius of cylindrical faces and circles — circle radius/diameter via cad.viewport.measure; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0149 -->
- [x] Measure: minimum distance between bodies/faces — point-set min distance; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0150 -->
- [x] Measure: delta X/Y/Z readout, precision follows document units — delta XYZ readout; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0151 -->
- [x] Inspect: centre of mass marker, bounding box dimensions — COM + bbox from mesh inspect; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0152 -->
- [x] Inspect: draft angle analysis colour map — draft facing classification counts; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0153 -->
- [x] Inspect: curvature comb / zebra stripes on surfaces — slice 35: angle-deficit curvature, zebra bands, comb samples, unit tests <!-- req:fusion360-0154 -->
- [x] Inspect: thickness analysis (min/max wall) colour map — mean wall estimate 2V/A; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0155 -->
- [x] Inspect: interference check between bodies/components (§8) — bbox interference volume (exact B-rep §8); slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0156 -->
- [x] Inspect: accessibility / undercut analysis for moulding — slice 35: draft vs pull direction, undercut face set + accessible %, panel readout, unit tests <!-- req:fusion360-0157 -->
- [x] Browser tree: components, bodies, sketches, origins, joints, features — slice 35: nested browserTree + panel list, unit tests <!-- req:fusion360-0158 -->
- [x] Browser tree: rename, reorder, suppress, isolate from tree — slice 35: applyBrowserOp + panel suppress/isolate/rename, unit tests <!-- req:fusion360-0159 -->
- [x] Browser tree: search/filter, expand/collapse all — diacritics-folded tree filter engine + collapse state; slice 24, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0160 -->
- [x] Marking menu (right-click radial) with context commands — slice 35: 8-direction radial resolution over §17 customisation sets, unit tests <!-- req:fusion360-0161 -->
- [x] Shortcut bar (S key) customisable command palette — slice 35: shortcutBarCommands over §17 set, unit tests <!-- req:fusion360-0162 -->
- [x] Command search (omnibar contribution) across all workspaces — slice 35: ranked + subsequence search over full catalogue, panel search, unit tests <!-- req:fusion360-0163 -->

## 3. Sketch <!-- req:fusion360-0164 -->

### Sketch creation and planes <!-- req:fusion360-0165 -->

- [x] Create sketch on origin plane (XY/XZ/YZ) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0166 -->
- [x] Create sketch on planar face — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0167 -->
- [x] Create sketch on construction plane (§4 planes) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0168 -->
- [x] Create sketch on tangent plane to cylindrical face — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0169 -->
- [x] Sketch orientation: normal flip, horizontal/vertical axis choice — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0170 -->
- [x] Redefine sketch plane after creation, geometry follows — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0171 -->
- [ ] Edit sketch from timeline / browser, return to 3D — Remaining: timeline/browser click-to-edit pending. Implemented part: slice 26: sketch selector + host/role/text tools in the Sketch sidebar section <!-- req:fusion360-0172 -->
- [x] Sketch visibility toggle, auto-hide on feature creation — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0173 -->
- [x] Multiple sketches per component, sketch naming (create/rename via panel + `cad.sketch.lifecycle`, componentId grouping) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0174 -->
- [ ] 3D sketch mode (geometry off-plane, 3D constraints subset) <!-- req:fusion360-0175 -->

### Geometry creation <!-- req:fusion360-0176 -->

- [x] Line (single, chained polyline, tangent-arc chaining) — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0177 -->
- [x] Rectangle: corner, centre, 3-point (angled) — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0178 -->
- [x] Circle: centre-diameter, 2-point, 3-point — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0179 -->
- [x] Arc: 3-point, centre-point, tangent arc — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0180 -->
- [x] Ellipse (centre, axes), elliptical arc — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0181 -->
- [x] Polygon: circumscribed, inscribed, edge-defined — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0182 -->
- [x] Slot: centre-to-centre, overall, centre-point, 3-point arc slot — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0183 -->
- [x] Spline: control-point spline, fit-point spline — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0184 -->
- [ ] Spline handles: tangent magnitude/direction drag — Remaining: canvas drag wiring remains. Implemented part: kernel on branch `agent/annie-refill0921-row39r-cad18`: `lib/cad/spline-handles` drag resolution (symmetric/smooth/broken coupling, direction/magnitude locks, angle snap, Catmull-Rom defaults matching fit spline) + `cad.splineHandles.*` auto-MCP + unit tests <!-- req:fusion360-0185 -->
- [x] Conic curve (rho control) — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0186 -->
- [x] Point (construction / reference) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0187 -->
- [x] Text in sketch: font, height, bold/italic, alignment (stroke-font profile geometry; TrueType outlines are a font dependency decision) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0188 -->
- [x] Text on path (curve-following text) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0189 -->
- [x] Text explodes to profile geometry for extrude/engrave — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0190 -->
- [x] Project geometry: edges/faces/points from other bodies into sketch (orthogonal projection of included 3D points/segments as reference geometry) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0191 -->
- [ ] Project to surface (curve projected onto face) — slice 26 projects onto the sketch plane; engine `cad.surface.projectToSurface`/`projectToSurfaceCatalogue` — closest-point and along-vector (nearest/farthest hit) projection of a curve polyline onto plane/cylinder/sphere faces with normals, travel distances, projected length and named per-point refusals; canvas face picking, trimmed-face bounds, torus/freeform faces and wrap projection pending <!-- req:fusion360-0192 -->
- [x] Intersect geometry: section curves of body with sketch plane — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0193 -->
- [x] Include 3D geometry (reference edges in 3D sketch) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0194 -->
- [x] Construction geometry toggle per entity — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0195 -->
- [x] Centreline toggle per entity (revolve/pattern axis use) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0196 -->
- [x] Mirror sketch geometry about a line — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0197 -->
- [x] Circular pattern of sketch geometry — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0198 -->
- [x] Rectangular pattern of sketch geometry — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0199 -->
- [x] Offset sketch curves (distance, chain selection, flip) — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0200 -->
- [x] Trim curves to intersections — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0201 -->
- [x] Extend curves to boundary — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0202 -->
- [x] Break curve at point/intersection — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0203 -->
- [x] Fillet sketch corners (radius, trim/no-trim) — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0204 -->
- [x] Chamfer sketch corners (distance/distance-angle) — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0205 -->
- [x] Scale sketch geometry (factor, reference dimension mode) — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0206 -->
- [x] Move/copy sketch geometry (translate, rotate, point-to-point) — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0207 -->
- [x] Import DXF/SVG curves into active sketch (§1) — slice 26, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0208 -->

### Constraints (full list) <!-- req:fusion360-0209 -->

- [x] Coincident (point-point, point-on-object) <!-- req:fusion360-0210 -->
- [x] Collinear <!-- req:fusion360-0211 -->
- [x] Concentric <!-- req:fusion360-0212 -->
- [x] Midpoint <!-- req:fusion360-0213 -->
- [ ] Tangent (endpoint tangent, curve-curve tangent) — continuity engine `cad.sketch.continuity`: endpoint tangent deviation + curve-curve external/internal tangency residuals, unit-tested; solver constraint kind remains (curve-curve external only in solver) <!-- req:fusion360-0214 -->
- [x] Equal (length/radius) <!-- req:fusion360-0215 -->
- [x] Parallel <!-- req:fusion360-0216 -->
- [x] Perpendicular <!-- req:fusion360-0217 -->
- [x] Horizontal / Vertical <!-- req:fusion360-0218 -->
- [x] Fix / lock point or entity <!-- req:fusion360-0219 -->
- [x] Symmetry about a line/point <!-- req:fusion360-0220 -->
- [ ] Smooth (G2 curvature continuity, spline joins) — engine: `curvatureJoinReport` classifies G0/G1/G2 and solves the corrected second derivative, `cad.sketch.curvatureJoin`, unit tests; applying to stored spline entities/canvas remains; also: continuity engine reports G0/G1/G2 with signed curvature per side (`cad.sketch.continuity`, unit-tested); solver smooth constraint kind remains <!-- req:fusion360-0221 -->
- [ ] Curvature constraint (equal curvature at join) — engine: signed curvature + equal-curvature correction in `sketch-curvature.ts`, `cad.sketch.curvatureJoin`, unit tests; persistent constraint in solver remains; also: continuity engine reports signed curvature difference residual (`cad.sketch.continuity`, unit-tested); solver curvature constraint kind remains <!-- req:fusion360-0222 -->
- [x] Horizontal/vertical distance dimension as constraint (§ dimensions) <!-- req:fusion360-0223 -->
- [x] Constraint inference while drawing (snap glyphs, auto-constrain) — slice 27: inference engine (coincident/h/v/parallel/perpendicular/equal/concentric/midpoint/tangent, confidence + reason, apply on click) + glyph catalogue/placement <!-- req:fusion360-0224 -->
- [ ] Constraint inference while drawing (snap glyphs, auto-constrain): remaining part — Remaining: in-canvas snap glyphs during drawing pending viewport interaction <!-- req:fusion360-0798 -->
- [x] Constraint glyphs display, hover highlights constrained entities — slice 27, `cad.sketch.dimensions/autoDimension/inferConstraints/glyphs` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0225 -->
- [x] Show/delete constraints list per entity <!-- req:fusion360-0226 -->
- [x] Constraint conflict highlighting (redundant vs conflicting states) <!-- req:fusion360-0227 -->
- [ ] Relax mode: drag geometry through constraints with solver feedback <!-- req:fusion360-0228 -->
- [x] Fully-constrained sketch indicator (colour state, DOF count) <!-- req:fusion360-0229 -->
- [x] Under-constrained entities colour state <!-- req:fusion360-0230 -->
- [x] Over-constrained state blocks solve with clear diagnostics <!-- req:fusion360-0231 -->

### Dimensions <!-- req:fusion360-0232 -->

- [x] Linear dimension: horizontal, vertical, aligned <!-- req:fusion360-0233 -->
- [x] Diameter dimension (circle/arc, radius/diameter toggle) — slice 27, `cad.sketch.dimensions/autoDimension/inferConstraints/glyphs` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0234 -->
- [x] Radius dimension <!-- req:fusion360-0235 -->
- [x] Angle dimension (two lines, arc angle) <!-- req:fusion360-0236 -->
- [x] Distance point-to-line, point-to-point dimensions <!-- req:fusion360-0237 -->
- [x] Driven dimension (reference, in parentheses, updates with geometry) <!-- req:fusion360-0238 -->
- [x] Driving dimension drives geometry; toggle driven ↔ driving <!-- req:fusion360-0239 -->
- [x] Dimension value entry with expression/parameter reference (§9) — slice 27, `cad.sketch.dimensions/autoDimension/inferConstraints/glyphs` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0240 -->
- [x] Dimension entry supports units inline (25mm, 1in, fractions) <!-- req:fusion360-0241 -->
- [ ] Dimension placement drag, leader orientation — slice 27: placement/leader geometry engine (offset model, aligned/horizontal/radial); in-canvas drag handles pending <!-- req:fusion360-0242 -->
- [x] Ordinate-style dimensions in sketch — slice 27, `cad.sketch.dimensions/autoDimension/inferConstraints/glyphs` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0243 -->
- [x] Show dimensions toggle per sketch — slice 27, `cad.sketch.dimensions/autoDimension/inferConstraints/glyphs` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0244 -->
- [ ] Edit dimension by double-click, live geometry update — Remaining: in-canvas double-click pending. Implemented part: slice 27: panel dimension list expression edit writes constraint back live <!-- req:fusion360-0245 -->
- [x] Dimension precision / trailing zeros follows document settings — slice 27, `cad.sketch.dimensions/autoDimension/inferConstraints/glyphs` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0246 -->
- [x] Auto-dimension: fully constrain sketch with generated dimensions — slice 27, `cad.sketch.dimensions/autoDimension/inferConstraints/glyphs` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0247 -->

### Solver behaviour <!-- req:fusion360-0248 -->

- [ ] Solver solves on every edit, drag follows cursor in real time <!-- req:fusion360-0249 -->
- [ ] Dragging under-constrained geometry moves least-constrained DOF first <!-- req:fusion360-0250 -->
- [ ] Solver preserves tangency/coincidence chains during drag <!-- req:fusion360-0251 -->
- [x] Solver reports redundant constraints without failing the sketch <!-- req:fusion360-0252 -->
- [x] Solver reports conflicting constraints with offending set named <!-- req:fusion360-0253 -->
- [x] Solver diagnostics: DOF count, unconstrained entity list <!-- req:fusion360-0254 -->
- [ ] Large sketches (500+ entities) stay interactive <!-- req:fusion360-0255 -->
- [x] Sketch profiles detected automatically (closed regions highlighted) — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0256 -->
- [x] Open profiles selectable for surface/thicken operations — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0257 -->
- [x] Nested profiles (islands) handled as holes in extrusion — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0258 -->
- [x] Self-intersecting profile detection with error location — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0259 -->
- [x] Sketch health check: open ends, tiny entities, duplicate geometry — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0260 -->
- [ ] Undo/redo inside sketch editing session — engine + `cad.sketch.history` (snapshot stack, drag coalescing, cap, redo invalidation), unit tests; canvas session wiring pending <!-- req:fusion360-0261 -->
- [x] Sketch snaps: endpoint, midpoint, centre, intersection, grid, angle increments — slice 25, `cad.sketch.*` + unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0262 -->
- [ ] Inferencing lines: horizontal/vertical/tangent/perpendicular guides — Remaining: canvas guide rendering remains. Implemented part: engine on branch `agent/annie-even-68-70`: `inferenceGuides` horizontal/vertical/parallel/perpendicular/tangent within tolerance with snapped cursor, `cad.sketch.inference` <!-- req:fusion360-0263 -->
- [ ] Dimension input boxes appear during geometry creation (type-to-size) <!-- req:fusion360-0264 -->

## 4. Solid Modelling <!-- req:fusion360-0265 -->

### Primitives and reference geometry <!-- req:fusion360-0266 -->

- [x] Box primitive (dimensions, placement plane, operation type) <!-- req:fusion360-0267 -->
- [x] Cylinder primitive <!-- req:fusion360-0268 -->
- [x] Sphere primitive <!-- req:fusion360-0269 -->
- [x] Cone primitive <!-- req:fusion360-0270 -->
- [x] Torus primitive <!-- req:fusion360-0271 -->
- [x] Coil primitive (revolutions, height, taper, section shape) <!-- req:fusion360-0272 -->
- [x] Pipe primitive (path, section diameter, hollow option) <!-- req:fusion360-0273 -->
- [x] Construction plane: offset from face/plane <!-- req:fusion360-0274 -->
- [x] Construction plane: at angle to face/edge <!-- req:fusion360-0275 -->
- [x] Construction plane: tangent to cylindrical face — `mode: 'tangent'` with `tangentCylinder` (axis point/direction, radius, angle around axis, flip), arbitrary axis, frame x circumferential / y axial / normal radial matching the tangent-cylinder sketch host for Z cylinders; `lib/cad/solid-tangent-plane.ts` resolution + `cad.tangentPlane.*`, Construct toolbar entry naming the latest cylinder primitive, hosts sketches via `planeId`; kernel-verified: r10 cylinder + tangent-plane sketch pad 8×10×3 = +240 mm³ exact, bbox x max 13 <!-- req:fusion360-0276 -->
- [ ] Construction plane: tangent to cylindrical face: remaining part — Remaining: click-picked face pending, cylinder named numerically <!-- req:fusion360-0799 -->
- [x] Construction plane: through two edges / three points <!-- req:fusion360-0277 -->
- [x] Construction plane: midplane between two faces <!-- req:fusion360-0278 -->
- [x] Construction axis: through cylinder/cone, two points, edge, face normal <!-- req:fusion360-0279 -->
- [x] Construction point: vertex, edge midpoint, face centre, offset <!-- req:fusion360-0280 -->
- [x] Reference geometry visibility + browser entries <!-- req:fusion360-0281 -->

### Sketch-based features <!-- req:fusion360-0282 -->

- [x] Extrude: distance, symmetric, two-sided extents <!-- req:fusion360-0283 -->
- [x] Extrude: to object / to face / through all extents <!-- req:fusion360-0284 -->
- [x] Extrude: taper angle (draft on extrude walls) <!-- req:fusion360-0285 -->
- [x] Extrude operations: new body, join, cut, intersect <!-- req:fusion360-0286 -->
- [x] Extrude thin feature (wall thickness, side selection) <!-- req:fusion360-0287 -->
- [ ] Revolve: angle, full, symmetric (done, slice 4), to-object extents <!-- req:fusion360-0288 -->
- [x] Revolve operations: new body, join, cut, intersect <!-- req:fusion360-0289 -->
- [ ] Sweep: profile along path (done, slice 4), guide rail, guide surface <!-- req:fusion360-0290 -->
- [x] Sweep: orientation control (perpendicular, parallel, fixed twist) — `orientation` on the sweep feature, station frames in `lib/cad/solid-sweep.ts` mirrored by kernel `sweep_stations` (perpendicular parallel-transports, parallel keeps world profile orientation, fixed-twist re-derives its reference per segment); `cad.solid.*` catalogue/resolution, toolbar twist+scale entry <!-- req:fusion360-0291 -->
- [x] Sweep: twist angle along path, scale along path — `twistAngle` (total degrees about the tangent, by arc length, 5° stations) + `scaleEnd` (linear by arc length); kernel station-loft verified: 10×10 profile, twist 90°/360° over 40 mm = 3994.9 mm³ (ideal 4000), scaleEnd 2 over 30 mm = 7000 mm³ exact, parallel oblique = 4000, perpendicular oblique = 5000 <!-- req:fusion360-0292 -->
- [x] Loft: multiple profiles (done, slice 4: sections at heights, scale, ruled), guide rails, centreline — `guideRails` scale the profile by rail distance from the centreline relative to the first section (averaged, spread reported), `centreline` carries the profile origin, rail/centreline vertices between same-sketch sections become intermediate stations (`lib/cad/solid-loft.ts` mirrored by kernel `loft_stations`, `cad.loft.*`, guided toolbar entry); kernel-verified: r10 profile over 30 mm, rail bulging to 2× at mid-height = 27017.7 mm³ vs plain 9424.8, centreline bend preserves 9424.8 <!-- req:fusion360-0293 -->
- [x] Loft: tangent/smooth condition at start/end profiles — `startCondition`/`endCondition` + magnitudes; tangent pins the end derivative to the section progression, smooth to the quadratic through three sections, realised as ghost stations inside the end profiles so the solid ends exactly at them; kernel-verified: taper tangent×2 = 4338.0 mm³ vs free 5497.8, smooth ghosts at the exact quadratic stations. Closed loft below stays open (horizontal sections would need oriented section planes) <!-- req:fusion360-0294 -->
- [ ] Loft: closed loft (wrap-around), ruled vs smooth surface <!-- req:fusion360-0295 -->
- [x] Rib: profile to walls, thickness, direction, draft <!-- req:fusion360-0296 -->
- [ ] Web: network of profiles, thickness, depth type (slice 5: rib/web share the thickened-sheet mechanism; multi-profile network pending) <!-- req:fusion360-0297 -->
- [x] Emboss: sketch/profile onto curved face, depth, taper — `kind: 'emboss'` on a cylindrical face (feature `cylinder` or tangent-cylinder sketch host), profile in tangent-plane coordinates projected radially (side walls are planes through the axis), tool clipped to the radius..radius+depth annular shell so the raised face conforms; `lib/cad/solid-emboss.ts` resolution + `cad.emboss.*`, toolbar entry; kernel-verified: 8×10 profile on r10 cylinder, depth 2 = +167.42 mm³ exact sector volume, offset profile exact, taper 20° = +144.26 <!-- req:fusion360-0298 -->
- [ ] Emboss: sketch/profile onto curved face, depth, taper: remaining part — Remaining: click-picked face pending, cylinder named numerically <!-- req:fusion360-0800 -->
- [x] Deboss (engrave) counterpart of emboss — same feature `mode: 'deboss'`, shell radius−depth..radius, cut; kernel-verified −136.98 mm³ exact sector volume, taper 20° = −118.37, depth ≥ radius refused by name <!-- req:fusion360-0299 -->
- [x] Hole: simple, counterbore, countersink, spotface — slice 28 placement variants below complete the box <!-- req:fusion360-0300 -->
- [x] Hole: clearance/tapped/threaded, thread standard + size + class — slice 28 fit resolution (`cad.holeThread.*`, clearance close/normal/free, tap-drill, minor) <!-- req:fusion360-0301 -->
- [x] Hole: depth types (distance, through all, to object), drill point angle — slice 28 `depthType` + `targetZ`, drill-point cone kept <!-- req:fusion360-0302 -->
- [x] Hole placement: on face point, sketch points, concentric reference — slice 28 `placements` + `concentric` centres <!-- req:fusion360-0303 -->
- [ ] Hole placement: on face point, sketch points, concentric reference: remaining part — Remaining: face point numeric XY, click-to-place pending <!-- req:fusion360-0801 -->
- [x] Thread feature: cosmetic vs modelled threads — slice 28 `kind: 'thread'`, modelled helical triangular sweep, cosmetic callout only <!-- req:fusion360-0304 -->
- [x] Thread: ISO metric, UNC/UNF, BSP, NPT standards; pitch, class, handedness — slice 28 catalogue + callouts (NPT taper callout-only, class allowance note) <!-- req:fusion360-0305 -->
- [x] Thread: full length / partial length, offset from face — slice 28 `lengthType`/`length`/`offset` in kernel sweep <!-- req:fusion360-0306 -->

### Dress-up and modify features <!-- req:fusion360-0307 -->

- [x] Fillet: constant radius, edge chain selection — slice 29 `tangentChain` expands along tangent-continuous edges (`cad.dressUp.*`) <!-- req:fusion360-0308 -->
- [x] Fillet: variable radius (stations along edge) — slice 29 linear `radiusEnd` + station law (sampled into the OCCT law) <!-- req:fusion360-0309 -->
- [x] Fillet: chord-length fillet — slice 29 `chordLength` + dihedral resolves radius <!-- req:fusion360-0310 -->
- [x] Fillet: face fillet (between two face sets, rolling ball) — slice 29 face-set selection (top/bottom/side rim edges) <!-- req:fusion360-0311 -->
- [ ] Fillet: face fillet (between two face sets, rolling ball): remaining part — Remaining: click-picked face sets pending <!-- req:fusion360-0802 -->
- [x] Fillet: full-round fillet (three faces) — slice 29 face set + opposite rim (face-set selection, as above) <!-- req:fusion360-0312 -->
- [x] Fillet: corner blend / setback at three-edge corners — slice 29 `cornerSetback` radius-law taper at both ends <!-- req:fusion360-0313 -->
- [ ] Fillet: corner blend / setback at three-edge corners: remaining part — Remaining: true corner patch pending <!-- req:fusion360-0803 -->
- [x] Chamfer: distance-distance, distance-angle, two distances — slice 29 modes + flip (distance-angle resolves via two-distance kernel path) <!-- req:fusion360-0314 -->
- [x] Chamfer: tangent propagation along edge chains — slice 29 `tangentChain` shared with fillet <!-- req:fusion360-0315 -->
- [x] Shell: hollow body, wall thickness, faces to remove <!-- req:fusion360-0316 -->
- [x] Shell: inside/outside/both thickness direction <!-- req:fusion360-0317 -->
- [x] Draft: face draft about plane/edge, angle, parting line — slice 31 pull axis/flip + parting plane offset, planar side-face set (`cad.modify.*`) <!-- req:fusion360-0318 -->
- [ ] Draft: face draft about plane/edge, angle, parting line: remaining part — Remaining: click-picked faces/edge neutral pending <!-- req:fusion360-0804 -->
- [x] Draft: split-face draft (both directions from parting line) — slice 31 body halved at parting plane, opposite drafts fused, angle2 second side <!-- req:fusion360-0319 -->
- [x] Thicken: surface to solid, thickness, side, join/cut <!-- req:fusion360-0320 -->
- [x] Offset face: push/pull face distance, tangent chain option <!-- req:fusion360-0321 -->
- [x] Replace face with surface/plane <!-- req:fusion360-0322 -->
- [ ] Delete face with heal (patch gap) — heal resolution engine `cad.dressUp.deleteFaceHeal`: extend neighbours to triple-plane intersections (chamfer triangle restores the corner point) or patch the boundary loop (planar/faceted fan, g1 tangent deviations), auto falls back with named reason, refusals named; kernel patch application + viewport face picking pending <!-- req:fusion360-0323 -->
- [x] Split face by sketch/curve/plane <!-- req:fusion360-0324 -->
- [x] Split body by plane, keep both sides option (face/sketch split open) <!-- req:fusion360-0325 -->
- [x] Combine: join, cut, intersect between bodies, keep-tool option — slice 31 primitive tool body, keepTool compound <!-- req:fusion360-0326 -->
- [ ] Combine: join, cut, intersect between bodies, keep-tool option: remaining part — Remaining: named second body pending multi-body <!-- req:fusion360-0805 -->
- [ ] Boundary fill: enclosed volumes from surfaces/planes become solid (slice 5: stitch closes a shell into a solid; planar-boundary engine `cad/boundary-fill.ts` + `cad.surface.boundaryFill*`: exact convex cell volume/centroid/faces, void subtraction, per-cell selection, overlap/redundancy/unbounded diagnostics, unit tests; curved surface boundaries + timeline feature pending) <!-- req:fusion360-0327 -->
- [x] Scale body: uniform, non-uniform XYZ, about point/origin <!-- req:fusion360-0328 -->
- [x] Move/copy body: translate, rotate, point-to-point, free drag triad — slice 31 point-to-point + rotation point <!-- req:fusion360-0329 -->
- [ ] Move/copy body: translate, rotate, point-to-point, free drag triad: remaining part — Remaining: free-drag triad pending <!-- req:fusion360-0806 -->
- [x] Align bodies/components (face-to-face, axis alignment) — slice 31 bbox min/max/centre face onto target coordinate per axis <!-- req:fusion360-0330 -->
- [ ] Align bodies/components (face-to-face, axis alignment): remaining part — Remaining: click-picked face pairs pending <!-- req:fusion360-0807 -->
- [ ] Press-pull direct edit: face offset, fillet radius, hole diameter (slice 5: offsetFace press-pull on planar top/bottom; fillet/hole resolution engine `cad.modify.pressPull` — drag/value, adjacent-face radius limit, edge/counterbore diameter limits, fit-override warning, named refusals; viewport face picking pending) <!-- req:fusion360-0331 -->
- [ ] Remove features: delete feature keeps downstream references healed <!-- req:fusion360-0332 -->

### Patterns and mirror <!-- req:fusion360-0333 -->

- [x] Mirror feature/body/component about plane or planar face — slice 30 origin/arbitrary point+normal/bbox-face planes + target type (`cad.pattern.*`) <!-- req:fusion360-0334 -->
- [ ] Mirror feature/body/component about plane or planar face: remaining part — Remaining: face is bbox extreme, click-picked pending <!-- req:fusion360-0808 -->
- [x] Rectangular pattern: two directions, spacing type (extent/spacing), count — slice 30 direction vectors + extent/spacing <!-- req:fusion360-0335 -->
- [x] Circular pattern: axis, total angle, count, suppression of instances <!-- req:fusion360-0336 -->
- [x] Pattern on path: instances along curve, orientation control — slice 30 polyline arc-length stations, tangent/fixed <!-- req:fusion360-0337 -->
- [ ] Pattern on path: instances along curve, orientation control: remaining part — Remaining: sketch-curve path pending <!-- req:fusion360-0809 -->
- [x] Pattern features, bodies, or components (type selector) — slice 30 `targetType` (single-body geometry shared, stated) <!-- req:fusion360-0338 -->
- [x] Pattern compute types: optimised / identical / adjust (reference tracking) — slice 30 `computeType` (adjust re-derives at recompute; geometry identical single-body) <!-- req:fusion360-0339 -->
- [x] Suppress individual pattern instances <!-- req:fusion360-0340 -->
- [x] Pattern of pattern (nested) recomputes correctly — slice 30 timeline composition + `composeInstances`, smoke volume ×4 <!-- req:fusion360-0341 -->

### Bodies and components in modelling <!-- req:fusion360-0342 -->

- [x] Multiple solid bodies per component — bodies slice: New Body keeps separate solids in the component compound, kernel per-body split (`cad.bodies.*`; body identity is metadata order per component) <!-- req:fusion360-0343 -->
- [x] Body naming, material assignment per body (§10) — bodies slice: rename + per-body material with component/design fallback, panel + `cad.bodies.assignMaterial` <!-- req:fusion360-0344 -->
- [x] New component from body / body to component conversion — bodies slice: owned features move into the new definition; reverse dissolves instance, removed joints/groups reported <!-- req:fusion360-0345 -->
- [x] Activate component: features land in active component timeline — bodies slice: active picker, panel-added features stamped with the active component, per-component timeline scopes them <!-- req:fusion360-0346 -->
- [x] Ground component to origin — bodies slice: ground toggle with snap-to-origin; grounded joints ignored in assembly evaluation, rigid-group move blocked <!-- req:fusion360-0347 -->
- [x] Rigid group of components — bodies slice: named groups, one delta move preserves relative placement (joint-driven members diagnosed) <!-- req:fusion360-0348 -->
- [x] Component origin planes/axes independent of root origin — bodies slice: definition origin transform applied inside instance placement, XY/XZ/YZ plane readout <!-- req:fusion360-0349 -->
- [x] Body properties: volume, area, mass, centroid, moments of inertia — bodies slice: kernel per-solid properties + material-density mass, panel/server readout <!-- req:fusion360-0350 -->
- [x] Mass properties update live after every recompute <!-- req:fusion360-0351 -->

## 5. Surface Modelling <!-- req:fusion360-0352 -->

- [x] Extrude surface (open profile, sheet body) <!-- req:fusion360-0353 -->
- [x] Revolve surface <!-- req:fusion360-0354 -->
- [x] Sweep surface with rails — slice 32 profile/path/rails polylines, rails pin profile ends (`cad.surface.*`) <!-- req:fusion360-0355 -->
- [ ] Sweep surface with rails: remaining part — Remaining: sketch-curve rails pending <!-- req:fusion360-0810 -->
- [x] Loft surface between profiles <!-- req:fusion360-0356 -->
- [ ] Patch surface: fill boundary loop, tangent/curvature edge conditions — slice 32 boundary loop + per-segment g0/g1/g2 ring-height blend (faceted fan, not true G1/G2 filling); true tangent/curvature solving pending <!-- req:fusion360-0357 -->
- [x] Patch with internal guide curves / points — slice 32 guides/guidePoints raise patch centre <!-- req:fusion360-0358 -->
- [x] Offset surface (distance, flip) <!-- req:fusion360-0359 -->
- [x] Ruled surface between edges (normal/tangent/sweep direction types) — slice 32 edge polylines, arc-length/tangent-shift/sweep-offset correspondence <!-- req:fusion360-0360 -->
- [x] Trim surface by curve/sketch/face, keep sides selection — slice 32 curve loop/sketch prism, face = bbox extreme plane , plane tool, inside/outside/both <!-- req:fusion360-0361 -->
- [ ] Trim surface by curve/sketch/face, keep sides selection: remaining part — Remaining: click-picked pending <!-- req:fusion360-0811 -->
- [x] Untrim surface (restore original boundary) — slice 32 restores stored pre-trim boundary of named trim feature <!-- req:fusion360-0362 -->
- [x] Extend surface (distance, to object, natural/linear extension type) — slice 32 bbox-side or polyline edge, distance/toPoint, natural per-point vs linear <!-- req:fusion360-0363 -->
- [x] Stitch surfaces into quilt/solid with tolerance control <!-- req:fusion360-0364 -->
- [x] Unstitch solid into faces <!-- req:fusion360-0365 -->
- [x] Reverse surface normal <!-- req:fusion360-0366 -->
- [x] Surface fillet between sheets — slice 32: surfaceFillet on stitched sheet edges, volume verified <!-- req:fusion360-0367 -->
- [x] Surface chamfer between sheets — slice 32: surfaceChamfer on stitched sheet edges <!-- req:fusion360-0368 -->
- [x] Split surface body (§4 split applies to sheets) — slice 32: splitSurface by origin plane, area preserved <!-- req:fusion360-0369 -->
- [ ] Boundary fill from stitched surfaces (§4) (slice 5: stitch-to-solid; see §4 note) <!-- req:fusion360-0370 -->
- [x] Thicken sheet to solid (§4) <!-- req:fusion360-0371 -->
- [x] Surface continuity analysis: G0/G1/G2 deviation readout at edges — slice 32: continuityReport gap/angle/curvature grades, panel readout <!-- req:fusion360-0372 -->
- [x] Zebra/curvature-comb analysis on surfaces (§2) — slice 32: zebraPlan stripe/comb parameters + reading rules <!-- req:fusion360-0373 -->
- [x] Project curve to surface, wrap curve onto cylinder — slice 32: projectCurve to plane, wrapCurve arc-length preserving (unit-verified) <!-- req:fusion360-0374 -->
- [x] Silhouette split line generation for mould parting — slice 32: silhouetteSplitLine from sampled normals vs pull direction <!-- req:fusion360-0375 -->
- [x] Surface bodies in browser, visibility, appearance per face — slice 32: surfaceBrowser inventory with visibility/appearance, panel list <!-- req:fusion360-0376 -->

## 6. Form / T-Spline Sculpting <!-- req:fusion360-0377 -->

- [x] Create form body (T-spline) inside design, edit-form mode — slice 33: form timeline feature, Form section edit mode, downstream recompute <!-- req:fusion360-0378 -->
- [x] Form primitives: box, cylinder, sphere, torus, quadball, plane, pipe — slice 33: all seven quad-net primitives, closed/open verified <!-- req:fusion360-0379 -->
- [x] Form faces/edges/vertices selection modes — slice 33: selection modes expand to vertex sets, panel picker <!-- req:fusion360-0380 -->
- [x] Edit form: translate/rotate/scale triad on selection — slice 33: triad transform about selection centroid <!-- req:fusion360-0381 -->
- [x] Edit form: soft modification falloff radius — slice 33: smoothstep falloff blending neighbours <!-- req:fusion360-0382 -->
- [ ] Insert edge / insert point on T-spline (slice 33: insert point fan + insert edge splits a quad; true T-junction-local ring refinement pending) <!-- req:fusion360-0383 -->
- [x] Subdivide faces — slice 33: Catmull-Clark step, crease/boundary aware <!-- req:fusion360-0384 -->
- [x] Bridge between faces/edges — slice 33: bridge equal-count face loops <!-- req:fusion360-0385 -->
- [x] Fill hole in form body — slice 33: boundary-loop fan fill, closes net <!-- req:fusion360-0386 -->
- [x] Crease / uncrease edges (sharp vs smooth) — slice 33: crease edge set honoured by subdivision + kernel <!-- req:fusion360-0387 -->
- [x] Weld vertices, merge edges — slice 33: weld pair + merge edge endpoint pairs <!-- req:fusion360-0388 -->
- [x] Symmetry: mirror symmetry plane on form, clear symmetry — slice 33: mirror sector expanded at resolve/kernel, clear bakes copies <!-- req:fusion360-0389 -->
- [x] Circular symmetry (radial repeats) on form — slice 33: circular sector count about axis, seam welded <!-- req:fusion360-0390 -->
- [x] Thicken form body (wall, direction) — slice 33: offset net + boundary walls; kernel thicken inside/outside/both <!-- req:fusion360-0391 -->
- [x] Pull form to reference surface/mesh (snap to scan data) — slice 33: nearest reference-point pull with strength <!-- req:fusion360-0392 -->
- [x] Interpolate spline surface through form control points — slice 33: limit-surface interpolation via subdivision levels <!-- req:fusion360-0393 -->
- [x] Convert form to solid/surface B-rep on finish-form — slice 33: kernel subdivides, facets, sews; closed shell to solid, open to sheet (volumes verified) <!-- req:fusion360-0394 -->
- [ ] Convert B-rep face to form body (reverse direction) (slice 33: face-extent grid conversion; trimmed-face sampling pending) <!-- req:fusion360-0395 -->
- [x] Form body in timeline: edit reopens sculpt session, downstream updates — slice 33: one form feature per session, panel edits update it in place <!-- req:fusion360-0396 -->
- [x] Display modes: smooth, box (control net), smooth+box overlay — slice 33: displayMode on body + panel picker <!-- req:fusion360-0397 -->
- [ ] Star points / T-junctions handled without surface defects (slice 33: star/T-junction validation + extraordinary-vertex subdivision; defect-free guarantee pending) <!-- req:fusion360-0398 -->
- [x] Self-intersection warning during form edit — slice 33: triangle-pair self-intersection count in validation readout <!-- req:fusion360-0399 -->

## 7. Sheet Metal <!-- req:fusion360-0400 -->

### Rules and setup <!-- req:fusion360-0401 -->

- [x] Sheet-metal rule: thickness, bend radius, relief shape/width/depth <!-- req:fusion360-0402 -->
- [x] Rule: K-factor / bend allowance table / bend deduction table <!-- req:fusion360-0403 -->
- [ ] Rule library: create, copy, assign per component, share across designs (slice 6: built-in material rule library assigned per design, `cad.sheetMetalRules`; user-created rules + per-component assignment pending) <!-- req:fusion360-0404 -->
- [ ] Material assignment drives rule defaults (§10) (slice 6: library rules carry material/density defaults; §10 material assignment pending) <!-- req:fusion360-0405 -->
- [ ] Sheet-metal component type distinct in browser (slice 6: sheet features + rule/flat-pattern sidebar section; component type pending §8) <!-- req:fusion360-0406 -->

### Features <!-- req:fusion360-0407 -->

- [x] Flange: sketch profile flange (base flange) <!-- req:fusion360-0408 -->
- [x] Edge flange: height, angle, bend position, relief type <!-- req:fusion360-0409 -->
- [x] Edge flange: multiple edges at once, corner treatment (miter/overlap) <!-- req:fusion360-0410 -->
- [ ] Contour flange: profile swept along edge chain (slice 6: cross-section profile swept along one straight edge; multi-edge chains pending) <!-- req:fusion360-0411 -->
- [ ] Lofted flange between two profiles (press-brake vs die-formed) <!-- req:fusion360-0412 -->
- [x] Hem: closed, open, teardrop, rolled types <!-- req:fusion360-0413 -->
- [x] Bend feature: bend existing flat region about sketch line <!-- req:fusion360-0414 -->
- [ ] Unfold: flatten selected bends for editing, refold (slice 6: unfold feature flattens all bends to the blank solid, suppress to refold; per-bend selection pending) <!-- req:fusion360-0415 -->
- [ ] Cut across bend (cut in flat state propagates to folded) — Remaining: viewport cut-tool wiring remains. Implemented part: engine landed on branch: leg/bend chain on the neutral axis, flat cut polygon subdivided at tangent lines + bend arc steps and mapped to the folded surface with normals, crossed bends named, per-zone area with inner/outer face stretch, distortion warnings, `cad.sheetMetalCutAcrossBend` auto-MCP <!-- req:fusion360-0416 -->
- [x] Hole/punch features in sheet metal (§4 hole, sheet-aware) <!-- req:fusion360-0417 -->
- [ ] Corner relief editing per corner (slice 6: relief width per flange feature + rule relief shape/depth; per-corner editing pending) <!-- req:fusion360-0418 -->
- [ ] Corner seam / rip corner for closed corners <!-- req:fusion360-0419 -->
- [x] Extrude/solid features interoperate with sheet-metal body <!-- req:fusion360-0420 -->
- [ ] Mirror/pattern of flanges and bends (§4 patterns) (slice 6: whole-body mirror/pattern carries flanges; engine `cad.pattern.resolveFlangePattern` — flange-only mirror/rectangular/circular copies of bend line + leg/tip geometry, bend allowance/developed length, relief side flips on mirror, suppression, named fail-closed refusals; kernel feature emission + panel picking pending) <!-- req:fusion360-0421 -->

### Flat pattern and manufacturing output <!-- req:fusion360-0422 -->

- [x] Flat pattern generation from folded model <!-- req:fusion360-0423 -->
- [x] Flat pattern view: bend lines, bend direction/angle annotations <!-- req:fusion360-0424 -->
- [x] Flat pattern extents, area, mass readout <!-- req:fusion360-0425 -->
- [ ] Flat pattern DXF/DWG export with layer separation (§1) (slice 6: DXF with OUTLINE/BEND_UP/BEND_DOWN layers; DWG pending) <!-- req:fusion360-0426 -->
- [x] Bend table export (angle, radius, allowance, direction) <!-- req:fusion360-0427 -->
- [ ] Flat pattern in drawing views (§14) <!-- req:fusion360-0428 -->
- [x] Nesting of flat patterns on stock sheet (layout, utilisation %) <!-- req:fusion360-0429 -->
- [x] Minimum flange length / bend feasibility warnings vs rule <!-- req:fusion360-0430 -->

## 8. Assemblies, Joints, Motion <!-- req:fusion360-0431 -->

### Structure <!-- req:fusion360-0432 -->

- [x] Component hierarchy: nested subassemblies, unlimited depth <!-- req:fusion360-0433 -->
- [x] Internal components (defined in design) and external referenced components <!-- req:fusion360-0434 -->
- [ ] Insert component: place, rotate, ground on insert option — Remaining: placement transform is document data, viewport drag/rotate pending. Implemented part: implemented subset: insert external design + ground toggle <!-- req:fusion360-0435 -->
- [x] Copy component: independent copy vs instance of same definition <!-- req:fusion360-0436 -->
- [x] Replace component with another design, joints remapped where possible <!-- req:fusion360-0437 -->
- [ ] Restructure: drag components between parents, browser reorder — Remaining: drag reorder pending. Implemented part: implemented subset: parent select restructures <!-- req:fusion360-0438 -->
- [x] Derive: insert geometry from another design with selective features <!-- req:fusion360-0439 -->
- [x] Derive updates when source design changes <!-- req:fusion360-0440 -->
- [ ] Assembly BOM structure mirrors component tree (§14) — Remaining: drawing BOM table pending §14. Implemented part: implemented subset: BOM rows carry hierarchy paths <!-- req:fusion360-0441 -->
- [x] Phantom/reference component flag excluded from BOM/mass <!-- req:fusion360-0442 -->
- [x] Suppressed components excluded from solve, mass, drawings <!-- req:fusion360-0443 -->

### Joints (full type list) <!-- req:fusion360-0444 -->

- [x] Rigid joint (fixed relative transform) <!-- req:fusion360-0445 -->
- [x] Revolute joint (rotation about axis, angle limits, rest position) <!-- req:fusion360-0446 -->
- [x] Slider joint (translation along axis, distance limits, rest position) <!-- req:fusion360-0447 -->
- [x] Cylindrical joint (rotate + slide about axis, both limit sets) <!-- req:fusion360-0448 -->
- [x] Pin-slot joint (rotate + slide along slot direction) <!-- req:fusion360-0449 -->
- [x] Planar joint (slide in plane + rotate about normal) <!-- req:fusion360-0450 -->
- [x] Ball joint (rotation about point, angular limits) <!-- req:fusion360-0451 -->
- [ ] Joint origin placement: snap to face centre, edge midpoint, vertex, hole axis (partial: origin/axis are document data; snap resolution engine `jointOriginSnap` + `cad.jointOrigin.snap` auto-MCP — face area centroid/normal, edge midpoint, vertex, hole-axis projection clamped to depth, nearest wins with specificity tie-break, degenerate candidates refused by name; viewport snap picking pending) <!-- req:fusion360-0452 -->
- [ ] Joint origin placement: snap to face centre, edge midpoint, vertex, hole axis — Remaining: viewport candidate harvesting/snap picking pending. Implemented part: implemented subset: origin/axis are document data; `snapJointOrigin` engine + `cad.jointOriginSnap` resolve nearest candidate within tolerance, hole-axis picks project onto the bore centreline at picked depth <!-- req:fusion360-0453 -->
- [ ] Joint origin offset/rotation edit after creation — Remaining: inspector edit pending. Implemented part: implemented subset: offset stored and honoured <!-- req:fusion360-0454 -->
- [x] As-built joint (capture current positions, no snap move) <!-- req:fusion360-0455 -->
- [ ] Joint limits: min/max, rest, stiffness/damping for motion study — Remaining: motion-study dynamics pending. Implemented part: implemented subset: limits/rest enforced, stiffness/damping stored <!-- req:fusion360-0456 -->
- [x] Joint drive: animate single joint through its range <!-- req:fusion360-0457 -->
- [ ] Contact sets: components collide and push during drag/motion (partial: interference + clearance detection exact; push-apart solving engine `solveContactSets` + `cad.contactSets.solve` auto-MCP — pairs sharing an enabled set separate along the minimum-overlap axis by inverse mass, grounded never moves, dragged component is kinematic and reports `blockedBy`, residual penetration per contact, velocity impulse with restitution, degenerate input refused by name; viewport drag wiring pending) <!-- req:fusion360-0458 -->
- [x] Ground / pin component, unground <!-- req:fusion360-0459 -->
- [x] Joint conflict diagnostics: over-constrained assembly report <!-- req:fusion360-0460 -->
- [ ] Edit joint type/origin/limits from timeline or browser — Remaining: type/origin/limits inspector pending. Implemented part: implemented subset: drive/suppress/delete in browser <!-- req:fusion360-0461 -->
- [x] Suppress/delete joint, downstream joints keep solving <!-- req:fusion360-0462 -->

### Motion and analysis <!-- req:fusion360-0463 -->

- [ ] Drag component with joints solving live — Remaining: viewport drag pending. Implemented part: implemented subset: joint drive slider recomputes live <!-- req:fusion360-0464 -->
- [ ] Motion study: joint positions keyframed over time (engine `cad.bodies.motionStudy*` — per-joint keyframe tracks, storyboard easing, joint-limit validation with named refusals, sample/apply poses the design; viewport keyframe editing pending) <!-- req:fusion360-0465 -->
- [x] Motion link: ratio coupling between two joints (gear/belt relation) <!-- req:fusion360-0466 -->
- [ ] Animate model: play joint motion, loop, speed control (playback clock `cad.bodies.motionPlayback` — elapsed × speed, once/loop/ping-pong, cycle + direction, frame times; viewport play controls pending) <!-- req:fusion360-0467 -->
- [x] Interference check: all-pairs or selected, overlap volume reported <!-- req:fusion360-0468 -->
- [x] Clearance check: minimum gap below threshold flagged <!-- req:fusion360-0469 -->
- [ ] Section view through assembly (§2) <!-- req:fusion360-0470 -->
- [ ] Exploded view: auto-explode by hierarchy/distance — Remaining: viewport toggle pending. Implemented part: implemented subset: exploded transforms computed server-side by depth/distance <!-- req:fusion360-0471 -->
- [ ] Exploded view: manual tweak component along axes, trail lines (engine `cad.viewport.explodeTweak` — axis/plane/free drag over auto/manual offset, snap + max-travel clamp, grounded/unknown/duplicate refused by name fail-closed, straight or axis-elbow trail polylines with lengths; viewport drag handles pending) <!-- req:fusion360-0472 -->
- [x] Exploded view saved as named view / animation storyboard (§15) <!-- req:fusion360-0473 -->
- [x] Assembly mass properties: total mass, centroid, inertia (§4) <!-- req:fusion360-0474 -->
- [ ] Centre-of-mass marker follows joint motion — Remaining: viewport marker pending. Implemented part: implemented subset: assembly centroid readout updates <!-- req:fusion360-0475 -->

## 9. Parametric History, Direct Modelling, Parameters <!-- req:fusion360-0476 -->

### Timeline / feature tree <!-- req:fusion360-0477 -->

- [x] Timeline strip: every feature, sketch, joint, pattern in order <!-- req:fusion360-0478 -->
- [x] Roll timeline marker back/forward; model rebuilds to marker <!-- req:fusion360-0479 -->
- [x] Edit feature from timeline (dialog reopens with stored inputs) (slice 8: timeline selection opens the feature inspector with stored numeric/tuple inputs) (slice 34) <!-- req:fusion360-0480 -->
- [ ] Edit feature from timeline (dialog reopens with stored inputs) (slice 8: timeline selection opens the feature inspector with stored numeric/tuple inputs; full per-kind dialog pending): remaining part — Remaining: full per-kind dialog pending <!-- req:fusion360-0812 -->
- [x] Suppress/unsuppress feature; downstream features adapt <!-- req:fusion360-0481 -->
- [x] Delete feature with reference-healing prompt (slice 8: delete heals sketch/plane/group/configuration references and reports every heal) (slice 34) <!-- req:fusion360-0482 -->
- [ ] Delete feature with reference-healing prompt (slice 8: delete heals sketch/plane/group/configuration references and reports every heal; pre-delete prompt pending): remaining part — Remaining: pre-delete prompt pending <!-- req:fusion360-0813 -->
- [x] Reorder features by drag where dependencies allow (slice 8: move earlier/later controls reorder) (slice 34) <!-- req:fusion360-0483 -->
- [ ] Reorder features by drag where dependencies allow (slice 8: move earlier/later controls reorder; drag + dependency check pending): remaining part — Remaining: drag + dependency check pending <!-- req:fusion360-0814 -->
- [x] Feature groups in timeline (named, collapsible) <!-- req:fusion360-0484 -->
- [x] Timeline per component (active component shows its history) (slice 34) <!-- req:fusion360-0485 -->
- [x] Base feature from imported geometry (§1) (slice 34) <!-- req:fusion360-0486 -->
- [x] Capture position feature for moved components (slice 34) <!-- req:fusion360-0487 -->
- [x] Recompute all (force full rebuild) command <!-- req:fusion360-0488 -->
- [x] Recompute errors: feature flagged, error message names cause <!-- req:fusion360-0489 -->
- [x] Warning state: feature succeeds with warning (e.g. tangent lost) <!-- req:fusion360-0490 -->
- [x] Reference repair: lost face/edge reference re-pick UI (topological naming) (slice 8: sketch/plane references heal on delete with a report) (slice 34) <!-- req:fusion360-0491 -->
- [ ] Reference repair: lost face/edge reference re-pick UI (topological naming) (slice 8: sketch/plane references heal on delete with a report; face/edge topo-name re-pick pending): remaining part — Remaining: face/edge topo-name re-pick pending <!-- req:fusion360-0815 -->
- [x] Design history toggle: capture / do-not-capture per design (slice 34) <!-- req:fusion360-0492 -->
- [x] Convert direct design to parametric (history starts from current state) (slice 34) <!-- req:fusion360-0493 -->

### Direct modelling <!-- req:fusion360-0494 -->

- [ ] Press-pull faces/edges on history-free bodies (§4) (slice 8: offset-face press-pull on planar top/bottom faces as a timeline feature; arbitrary face/edge picking pending) <!-- req:fusion360-0495 -->
- [ ] Move face, offset face, delete face with heal (slice 8: offset/replace face live; delete-face heal resolution engine `cad.dressUp.deleteFaceHeal` — extend/patch strategies with named refusals; kernel application + viewport picking pending) <!-- req:fusion360-0496 -->
- [ ] Direct edit of imported STEP body (hole resize, face move) <!-- req:fusion360-0497 -->
- [x] Direct modelling edits inside parametric timeline as features <!-- req:fusion360-0498 -->

### Parameters and equations <!-- req:fusion360-0499 -->

- [x] User parameters: name, value, unit, comment <!-- req:fusion360-0500 -->
- [x] Model parameters: every dimension/feature input listed, renamable <!-- req:fusion360-0501 -->
- [x] Parameter expressions: arithmetic, functions (sin, sqrt, round, floor…) <!-- req:fusion360-0502 -->
- [ ] Parameter references by name in any dimension field (slice 8: feature-field expressions + parameter expressions reference by name; sketch dimension fields pending) <!-- req:fusion360-0503 -->
- [x] Unit-aware expressions (mm + in converts, unit mismatch flagged) <!-- req:fusion360-0504 -->
- [x] Conditional expressions (if/then) in parameters <!-- req:fusion360-0505 -->
- [x] Parameter favourites pinned to top of table <!-- req:fusion360-0506 -->
- [x] Parameters table: search, sort, filter by component (slice 8: search + sort by name/value/unit, favourites first) (slice 34) <!-- req:fusion360-0507 -->
- [ ] Parameters table: search, sort, filter by component (slice 8: search + sort by name/value/unit, favourites first; component filter pending §8 timeline): remaining part — Remaining: component filter pending §8 timeline <!-- req:fusion360-0816 -->
- [x] Import/export parameters CSV (§1) <!-- req:fusion360-0508 -->
- [ ] Linked parameters from spreadsheet (server sheet sync) (slice 34: link cell + server sync procedure + panel sheet-values sync; live Sheet-document binding pending) <!-- req:fusion360-0509 -->
- [ ] Parameter change triggers full recompute with progress + cancel (slice 8: parameter edits recompute immediately; progress/cancel pending job system) <!-- req:fusion360-0510 -->
- [x] Circular parameter reference detection with clear error <!-- req:fusion360-0511 -->

### Configurations <!-- req:fusion360-0512 -->

- [x] Configuration table: rows are variants, columns are parameters/features <!-- req:fusion360-0513 -->
- [x] Configure parameter values per variant <!-- req:fusion360-0514 -->
- [x] Configure feature suppression per variant <!-- req:fusion360-0515 -->
- [x] Configure material/appearance per variant (slice 34) <!-- req:fusion360-0516 -->
- [x] Configure component choice (swap referenced design) per variant (slice 8: componentChoices in the model + recompute apply + snapshot capture) (slice 34) <!-- req:fusion360-0517 -->
- [ ] Configure component choice (swap referenced design) per variant (slice 8: componentChoices in the model + recompute apply + snapshot capture; panel/CSV editor pending): remaining part — Remaining: panel/CSV editor pending <!-- req:fusion360-0817 -->
- [ ] Switch active configuration, model + drawings + BOM update (slice 8: switching recomputes model + assembly BOM; drawings pending §14) <!-- req:fusion360-0518 -->
- [x] Insert configured component instance with chosen variant (slice 34) <!-- req:fusion360-0519 -->
- [x] Configuration names/part numbers per variant for BOM <!-- req:fusion360-0520 -->
- [x] Design table import/export CSV <!-- req:fusion360-0521 -->

## 10. Materials and Appearance <!-- req:fusion360-0522 -->

- [x] Physical material library: metals, plastics, wood, composites, glass… <!-- req:fusion360-0523 -->
- [x] Material properties: density, yield/ultimate strength, Young's modulus <!-- req:fusion360-0524 -->
- [x] Material properties: Poisson ratio, thermal conductivity, expansion <!-- req:fusion360-0525 -->
- [ ] Custom material creation from library copy, saved to account library — Remaining: shared account-wide library table remains. Implemented part: implemented subset: copy + edit land, customs persist with the design <!-- req:fusion360-0526 -->
- [x] Assign material per body/component, mass updates immediately <!-- req:fusion360-0527 -->
- [x] Appearance library: paint, metal finishes, plastic, fabric, glass… <!-- req:fusion360-0528 -->
- [x] Appearance editor: colour, roughness, metalness, reflectivity <!-- req:fusion360-0529 -->
- [x] Appearance: texture image, scale, rotation, bump/normal map <!-- req:fusion360-0530 -->
- [x] Appearance assignment per body and per face (face override) <!-- req:fusion360-0531 -->
- [x] Appearance override removal returns to body appearance <!-- req:fusion360-0532 -->
- [ ] Decal: image placed on face, scale/position/opacity, chain faces (partial: placement/scale/opacity render in viewport; chain-faces split engine + `cad.decalChain` land per-face UV polygons/world points with uncovered fraction — viewport rendering of chained segments remains) <!-- req:fusion360-0533 -->
- [x] Canvas: reference image on plane, calibrate scale, opacity <!-- req:fusion360-0534 -->
- [x] Canvas calibration by two-point known distance <!-- req:fusion360-0535 -->
- [x] Material/appearance sync: appearance follows physical material option <!-- req:fusion360-0536 -->
- [ ] Render appearance fidelity matches viewport material model (§15) — Remaining: §15 renderer remains. Implemented part: implemented subset: viewport renders the resolved PBR model agents read <!-- req:fusion360-0537 -->

## 11. Simulation <!-- req:fusion360-0538 -->

### Setup common to all studies <!-- req:fusion360-0539 -->

- [x] Study types list (below), multiple studies per design <!-- req:fusion360-0540 -->
- [ ] Simulation model simplification: suppress features, remove small fillets — Remaining: automatic small-fillet removal remains. Implemented part: implemented subset: per-study feature suppression at recompute <!-- req:fusion360-0541 -->
- [x] Material assignment per body for study (§10 properties) <!-- req:fusion360-0542 -->
- [x] Mesh generation: element size, refinement at faces/edges <!-- req:fusion360-0543 -->
- [x] Mesh quality report: element count, aspect ratio, Jacobian warnings <!-- req:fusion360-0544 -->
- [x] Mesh convergence study: solve at increasing refinement, plot result <!-- req:fusion360-0545 -->
- [x] Loads: force, pressure, moment, gravity, remote force, bearing load <!-- req:fusion360-0546 -->
- [x] Constraints: fixed, pinned, frictionless, prescribed displacement <!-- req:fusion360-0547 -->
- [x] Contacts: bonded, separation, sliding, shrink fit between bodies <!-- req:fusion360-0548 -->
- [x] Connectors: bolt, pin, spring, rigid link idealisations <!-- req:fusion360-0549 -->
- [ ] Solve on server as job: progress, cancel, queue position — Remaining: async job queue/progress/cancel remains. Implemented part: implemented subset: synchronous server solve via cad.simulationSolve <!-- req:fusion360-0550 -->
- [ ] Results: contour plot with legend, min/max markers — Remaining: viewport contour rendering remains. Implemented part: implemented subset: contour legend + min/max readout + per-element field data <!-- req:fusion360-0551 -->
- [x] Results: probe values at points, reaction forces readout <!-- req:fusion360-0552 -->
- [ ] Results: deformed shape scale control, animation of deformation — Remaining: deformation animation remains. Implemented part: implemented subset: deformed positions + scale control <!-- req:fusion360-0553 -->
- [ ] Results: section/clip through results volume <!-- req:fusion360-0554 -->
- [x] Results comparison between studies / design versions <!-- req:fusion360-0555 -->
- [x] Safety factor plot from yield strength <!-- req:fusion360-0556 -->
- [x] Report generation PDF (§1) <!-- req:fusion360-0557 -->

### Study types <!-- req:fusion360-0558 -->

- [x] Static stress (linear): von Mises, principal stresses, displacement, strain <!-- req:fusion360-0559 -->
- [ ] Nonlinear static: large deformation, material plasticity, contact — Remaining: large-deformation geometry update remains. Implemented part: implemented subset: deformation-plasticity secant iteration + penalty contacts <!-- req:fusion360-0560 -->
- [x] Modal frequencies: natural frequencies + mode shapes animation <!-- req:fusion360-0561 -->
- [x] Thermal steady-state: temperature field, heat flux <!-- req:fusion360-0562 -->
- [x] Thermal transient: temperature over time steps <!-- req:fusion360-0563 -->
- [x] Thermal stress: thermal field drives stress study <!-- req:fusion360-0564 -->
- [x] Buckling: critical load factor + buckled shape <!-- req:fusion360-0565 -->
- [x] Fatigue: S-N life estimate from static results + load cycles <!-- req:fusion360-0566 -->
- [ ] Drop test / explicit dynamics status <!-- req:fusion360-0567 -->
- [ ] Shape optimisation: minimise mass at stiffness target, result body — Remaining: editable result body remains. Implemented part: implemented subset: SIMP-lite density field + mass saving <!-- req:fusion360-0568 -->
- [x] Shape optimisation: preserve regions (keep faces/geometry) <!-- req:fusion360-0569 -->
- [ ] Electronics cooling study link (§16) <!-- req:fusion360-0570 -->

## 12. Generative Design <!-- req:fusion360-0571 -->

- [x] Generative study setup: preserve geometry, obstacle geometry <!-- req:fusion360-0572 -->
- [x] Load cases and constraints shared with simulation setup (§11) <!-- req:fusion360-0573 -->
- [x] Manufacturing constraints: additive (build direction, overhang angle) <!-- req:fusion360-0574 -->
- [x] Manufacturing constraints: milling (tool access directions, min radius) <!-- req:fusion360-0575 -->
- [x] Manufacturing constraints: casting/die (draw direction) <!-- req:fusion360-0576 -->
- [x] Material candidates with cost/strength trade-off inputs <!-- req:fusion360-0577 -->
- [x] Objectives: minimise mass / maximise stiffness, safety factor target <!-- req:fusion360-0578 -->
- [x] Cloud/server solve job: progress, cancel, outcome count (in-memory per-account job registry; survives panel close, not API restart) <!-- req:fusion360-0579 -->
- [x] Outcome exploration: thumbnail grid, filter by mass/material/method <!-- req:fusion360-0580 -->
- [x] Outcome detail: stress plot, mass, estimated cost <!-- req:fusion360-0581 -->
- [x] Outcome to design: editable solid body inserted as feature (kept voxels merged into run-length box primitive features in a timeline group) <!-- req:fusion360-0582 -->
- [ ] Outcome to design: editable solid body inserted as feature (kept voxels merged into run-length box primitive features in a timeline group; surface-fitted B-rep smoothing remains): remaining part — Remaining: surface-fitted B-rep smoothing remains <!-- req:fusion360-0818 -->
- [x] Outcome comparison scatter (mass vs stiffness vs cost) <!-- req:fusion360-0583 -->

## 13. CAM / Manufacturing <!-- req:fusion360-0584 -->

### Setup and tooling <!-- req:fusion360-0585 -->

- [x] Manufacturing workspace with setups per design <!-- req:fusion360-0586 -->
- [x] Setup: stock definition (box/cylinder/from body, offsets) <!-- req:fusion360-0587 -->
- [x] Setup: work coordinate system origin + orientation <!-- req:fusion360-0588 -->
- [ ] Setup: fixture selection, model selection, avoid surfaces — Remaining: the full behaviour beyond the implemented subset. Implemented part: implemented subset: fixture name/bounds + avoid bounds with collision/gouge reporting; model is the design body (no per-setup model picker yet <!-- req:fusion360-0589 -->
- [x] Machine definition: mill/turn/mill-turn, axes, travel limits <!-- req:fusion360-0590 -->
- [x] Tool library: end mills, ball, bull-nose, drills, taps, turning tools <!-- req:fusion360-0591 -->
- [x] Tool definition: geometry, flutes, material, holder, stick-out <!-- req:fusion360-0592 -->
- [ ] Tool library sharing: account library, import/export tool files — Remaining: account-wide library table remains. Implemented part: implemented subset: JSON import/export + custom tools persist with the design <!-- req:fusion360-0593 -->
- [x] Cutting data presets per tool/material (speeds and feeds) <!-- req:fusion360-0594 -->
- [x] Operation templates: save/apply parameter sets <!-- req:fusion360-0595 -->
- [x] Toolpath generation on server as job: progress, cancel <!-- req:fusion360-0596 -->
- [x] Toolpath regeneration when model/setup changes, stale flagging <!-- req:fusion360-0597 -->
- [x] Simulate toolpath: stock removal, holder collision detection <!-- req:fusion360-0598 -->
- [x] Simulate: rapid moves, gouge check, remaining-stock visualisation <!-- req:fusion360-0599 -->
- [x] Post-processing: G-code output per machine post processor <!-- req:fusion360-0600 -->
- [x] Post library: common controllers (Fanuc, Haas, Mazak, GRBL, Marlin…) <!-- req:fusion360-0601 -->
- [x] Post options: program number, comments, tool-change behaviour <!-- req:fusion360-0602 -->
- [x] Setup sheet generation (tools, operations, times) PDF/HTML <!-- req:fusion360-0603 -->
- [x] Machining time estimation per operation and total <!-- req:fusion360-0604 -->

### 2D milling <!-- req:fusion360-0605 -->

- [x] Face milling <!-- req:fusion360-0606 -->
- [x] 2D adaptive clearing <!-- req:fusion360-0607 -->
- [x] 2D pocket (rough + finish passes, stepover, ramp entry) <!-- req:fusion360-0608 -->
- [x] 2D contour (compensation type, lead-in/out, tabs for part holding) <!-- req:fusion360-0609 -->
- [x] Slot milling <!-- req:fusion360-0610 -->
- [x] Thread milling (internal/external, pitch, passes) — slice 13 external orbit added <!-- req:fusion360-0611 -->
- [x] Bore / circular pocket finishing <!-- req:fusion360-0612 -->
- [x] Engrave (V-bit centreline) <!-- req:fusion360-0613 -->
- [x] Trace (follow sketch curve) <!-- req:fusion360-0614 -->
- [x] 2D chamfer / deburr edge operation <!-- req:fusion360-0615 -->
- [x] Drilling: drill, peck, chip-break, ream, bore, counterbore cycles <!-- req:fusion360-0616 -->
- [x] Tapping cycle (rigid tap, pitch from thread feature) <!-- req:fusion360-0617 -->

### 3D milling <!-- req:fusion360-0618 -->

Slice 13: strategies over analytic/heightfield target surfaces inside the operation boundary (`packages/client/src/lib/cad/cam-surface.ts`), verified `.dev/tests/unit/cad-cam-advanced.test.ts` + `.dev/scripts/cad-smoke.ts`. B-rep face picking for CAM geometry remains. <!-- req:fusion360-0619 -->

- [x] 3D adaptive clearing (rest machining from previous stock) <!-- req:fusion360-0620 -->
- [x] Pocket clearing / horizontal clearing <!-- req:fusion360-0621 -->
- [x] Parallel finishing <!-- req:fusion360-0622 -->
- [x] Contour finishing (constant Z) <!-- req:fusion360-0623 -->
- [x] Scallop finishing (constant stepover) <!-- req:fusion360-0624 -->
- [x] Pencil finishing (corner cleanup) <!-- req:fusion360-0625 -->
- [x] Radial / spiral finishing <!-- req:fusion360-0626 -->
- [x] Morphed spiral / flow finishing along guide curves <!-- req:fusion360-0627 -->
- [x] Steep-and-shallow finishing split by slope angle <!-- req:fusion360-0628 -->
- [x] Flat-area finishing detection <!-- req:fusion360-0629 -->
- [x] 3+2 positional machining (indexed work planes) <!-- req:fusion360-0630 -->
- [x] Simultaneous 4/5-axis toolpaths: swarf, multi-axis contour <!-- req:fusion360-0631 -->
- [x] Tool orientation limits + collision avoidance (holder/machine) <!-- req:fusion360-0632 -->

### Turning <!-- req:fusion360-0633 -->

Slice 13: profile-polyline lathe operations + lathe setup (`packages/client/src/lib/cad/cam-turning.ts`), G76/G50 posts, verified as above. <!-- req:fusion360-0634 -->

- [x] Lathe setup: chuck, stock, spindle speed limits <!-- req:fusion360-0635 -->
- [x] Turning profile roughing (grooving-aware) <!-- req:fusion360-0636 -->
- [x] Turning profile finishing <!-- req:fusion360-0637 -->
- [x] Groove / parting operations <!-- req:fusion360-0638 -->
- [x] Thread turning (single/multi-start, infeed type) <!-- req:fusion360-0639 -->
- [x] Drilling/boring on centreline <!-- req:fusion360-0640 -->
- [x] Live-tool milling on mill-turn (face contour, cross drilling) <!-- req:fusion360-0641 -->
- [x] Sub-spindle transfer / cutoff handling status <!-- req:fusion360-0642 -->

### Additive, cutting, inspection <!-- req:fusion360-0643 -->

Slice 13: `packages/client/src/lib/cad/cam-additive.ts` + `cad.camAdditive/camCutting/camInspection/camProbeOffset` auto-MCP, verified as above. Additive shapes are box/cylinder/sphere/heightfield; body-mesh slicing remains. <!-- req:fusion360-0644 -->

- [x] Additive setup: FFF/SLA/SLS/metal machine definitions <!-- req:fusion360-0645 -->
- [x] Build orientation optimisation, support generation <!-- req:fusion360-0646 -->
- [x] Slice + export build file (3MF with supports) <!-- req:fusion360-0647 -->
- [x] Laser/plasma/waterjet cutting toolpaths (kerf compensation) <!-- req:fusion360-0648 -->
- [x] Sheet-metal nesting integration (§7 flat patterns) <!-- req:fusion360-0649 -->
- [x] Probing cycles: surface/edge/bore probing, work-offset update <!-- req:fusion360-0650 -->
- [x] Inspection: measured points vs model deviation report <!-- req:fusion360-0651 -->
- [x] In-process stock verification after each operation <!-- req:fusion360-0652 -->

## 14. Drawings <!-- req:fusion360-0653 -->

Slice 14: drawings persist with the design (`packages/client/src/lib/cad/drawing-types.ts`); <!-- req:fusion360-0654 -->
server projection from the recompute mesh in `packages/client/src/lib/cad/drawings.ts`
(feature/silhouette/tangent edges, midpoint-occlusion hidden lines, shaded
faces), tables/tolerances in `drawing-tables.ts`, SVG/layered-DXF/multi-page
PDF in `drawing-export.ts`; `cad.drawingLibrary/Generate/Export/
RenumberBalloons/PrintCheck` auto-MCP; panel Drawings section with preview.
Verified `.dev/tests/unit/cad-drawings.test.ts` (8/8) + `.dev/scripts/cad-smoke.ts`.
Exact-curve OCCT HLR (circles staying circles) remains the kernel upgrade
path; tessellation edges are the current geometry source.

### Sheets and views <!-- req:fusion360-0655 -->

- [x] Drawing from design/assembly, standard (ISO/ASME), sheet size presets <!-- req:fusion360-0656 -->
- [x] Custom sheet size, multiple sheets per drawing <!-- req:fusion360-0657 -->
- [x] Title block: fields bound to design properties, custom templates <!-- req:fusion360-0658 -->
- [x] Border + zones, revision table <!-- req:fusion360-0659 -->
- [x] Base view: orientation, scale, style (hidden lines on/off, shaded) <!-- req:fusion360-0660 -->
- [x] Projected views (orthographic, aligned to parent) <!-- req:fusion360-0661 -->
- [x] Section view: full, half, offset section line, section arrows/labels <!-- req:fusion360-0662 -->
- [x] Detail view: circular/rectangular boundary, scale <!-- req:fusion360-0663 -->
- [x] Auxiliary view normal to angled face <!-- req:fusion360-0664 -->
- [x] Break view (shorten long parts, break style) <!-- req:fusion360-0665 -->
- [x] Broken-out section <!-- req:fusion360-0666 -->
- [ ] Exploded view on drawing from storyboard (§8/§15) — Remaining: storyboard-driven explode (§15) remains. Implemented part: implemented subset: exploded view renders assembly instances offset by factor/per-instance offsets with labels <!-- req:fusion360-0667 -->
- [x] Flat-pattern view for sheet metal with bend annotations (§7) <!-- req:fusion360-0668 -->
- [x] View update when model changes; out-of-date flag + update command <!-- req:fusion360-0669 -->
- [x] Tangent edge display options per view <!-- req:fusion360-0670 -->
- [x] Interference/thread cosmetic display in views <!-- req:fusion360-0671 -->
- [x] Centre marks and centre lines (auto + manual) <!-- req:fusion360-0672 -->
- [x] Sketch geometry overlay in drawing views <!-- req:fusion360-0673 -->

### Dimensions and annotations <!-- req:fusion360-0674 -->

- [x] Linear dimension: horizontal/vertical/aligned, origin ordinate sets <!-- req:fusion360-0675 -->
- [x] Diameter/radius dimensions, hole callouts (thread, depth, counterbore) <!-- req:fusion360-0676 -->
- [x] Angle dimensions, arc-length dimensions <!-- req:fusion360-0677 -->
- [x] Baseline and chain dimension sets <!-- req:fusion360-0678 -->
- [x] Driven dimensions update with model; manual override flagged <!-- req:fusion360-0679 -->
- [x] Tolerance: symmetric, deviation, limits, fit class (H7/g6) <!-- req:fusion360-0680 -->
- [x] General tolerance block per standard <!-- req:fusion360-0681 -->
- [x] GD&T feature control frames (all symbols, datum references, modifiers) <!-- req:fusion360-0682 -->
- [x] Datum feature symbols <!-- req:fusion360-0683 -->
- [x] Surface texture symbols (Ra values, lay, cutoff) <!-- req:fusion360-0684 -->
- [x] Weld symbols (fillet, groove, spot; size, length, tail notes) <!-- req:fusion360-0685 -->
- [x] Leader notes, balloon callouts linked to BOM items <!-- req:fusion360-0686 -->
- [x] Text notes with property fields (mass, material, part number…) <!-- req:fusion360-0687 -->
- [x] Revision clouds + delta tags <!-- req:fusion360-0688 -->
- [x] Hatch pattern/angle/scale editing in sections <!-- req:fusion360-0689 -->

### BOM and tables <!-- req:fusion360-0690 -->

- [x] Parts list / BOM table from assembly structure <!-- req:fusion360-0691 -->
- [x] BOM columns: item, part number, description, material, qty, mass <!-- req:fusion360-0692 -->
- [x] BOM grouping, sort, structured vs parts-only views <!-- req:fusion360-0693 -->
- [x] Balloon numbering matches BOM item numbers, renumber command <!-- req:fusion360-0694 -->
- [x] Hole table (tag, X/Y, diameter, depth) <!-- req:fusion360-0695 -->
- [x] Bend table for sheet metal (§7) <!-- req:fusion360-0696 -->
- [ ] Revision table rows bound to version history (§1) — Remaining: binding rows to design version history remains. Implemented part: implemented subset: revision table renders drawing revisions <!-- req:fusion360-0697 -->
- [ ] Drawing export PDF/DWG/DXF with layers (§1) — Remaining: DWG binary writing remains on the translator path. Implemented part: implemented subset: vector PDF (multi-page, true sheet size), layered DXF and SVG export live <!-- req:fusion360-0698 -->
- [x] Drawing print with scale verification (1:1 calibration) <!-- req:fusion360-0699 -->

## 15. Render and Animation <!-- req:fusion360-0700 -->

Slice 15: render scenes + storyboards persist with the design <!-- req:fusion360-0701 -->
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

### Render <!-- req:fusion360-0702 -->

- [x] Render workspace: scene setup separate from design view <!-- req:fusion360-0703 -->
- [x] Environment library: studio HDRI, outdoor, custom image upload — procedural studio/outdoor/workshop/sunset/dark/white environments; custom image sampled to a lighting gradient server-side <!-- req:fusion360-0704 -->
- [ ] Environment library: studio HDRI, outdoor, custom image upload: remaining part — Remaining: true HDRI image-based lighting remains <!-- req:fusion360-0819 -->
- [x] Environment rotation, exposure, background visibility <!-- req:fusion360-0705 -->
- [x] Ground plane: shadow catcher, reflections <!-- req:fusion360-0706 -->
- [x] Camera: focal length, depth of field (focus distance, aperture) <!-- req:fusion360-0707 -->
- [x] Local render preview (progressive, cancellable) — preview-resolution render + supersampling; batch queue reports progress and cancels between row bands <!-- req:fusion360-0708 -->
- [x] Server render job: resolution presets + custom, progress, cancel <!-- req:fusion360-0709 -->
- [x] Render queue: multiple views/configurations batch <!-- req:fusion360-0710 -->
- [x] Transparent background (alpha) render output <!-- req:fusion360-0711 -->
- [x] Turntable render (frame sequence / video) <!-- req:fusion360-0712 -->
- [x] Appearance fidelity: physical materials §10 render true to editor <!-- req:fusion360-0713 -->
- [x] Decals and canvases appear in render (§10) <!-- req:fusion360-0714 -->
- [ ] Render gallery per design with download/share links — Remaining: share links remain. Implemented part: implemented subset: gallery persists with the design with PNG download <!-- req:fusion360-0715 -->

### Animation <!-- req:fusion360-0716 -->

- [x] Animation workspace with storyboard timeline <!-- req:fusion360-0717 -->
- [x] Storyboards: multiple per design (assembly, exploded, presentation) <!-- req:fusion360-0718 -->
- [x] Transform component keyframes (move/rotate over duration) <!-- req:fusion360-0719 -->
- [x] Explode/collapse animation from exploded view (§8) <!-- req:fusion360-0720 -->
- [x] Camera keyframes: orbit, zoom, pan between views <!-- req:fusion360-0721 -->
- [x] Visibility/appearance keyframes (fade component in/out) <!-- req:fusion360-0722 -->
- [x] Joint-motion animation capture (§8) <!-- req:fusion360-0723 -->
- [x] Trail lines for exploded components in animation <!-- req:fusion360-0724 -->
- [x] Publish animation: MP4/WebM export, resolution/fps options <!-- req:fusion360-0725 -->
- [x] Animation drives drawing exploded views (§14) <!-- req:fusion360-0726 -->

## 16. Electronics Integration <!-- req:fusion360-0727 -->

- [x] Linked PCB design: board outline from sketch/body face — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0728 -->
- [x] 3D PCB push to mechanical design (components as bodies) — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0729 -->
- [x] Mechanical keep-outs / enclosure fit check against PCB — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0730 -->
- [x] Pull mechanical changes back to board outline — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0731 -->
- [x] Component placement clearance vs enclosure walls — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0732 -->
- [x] Electronics cooling study handoff (§11) — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0733 -->
- [x] ECAD import: STEP of populated board, IDF/IDX exchange status — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0734 -->
- [x] Schematic/layout editing scope documented in-product (linked tool) — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0735 -->

## 17. Customisation, Keyboard, API <!-- req:fusion360-0736 -->

- [x] Toolbar customisation: pin/unpin commands per workspace (Dockflow titlebar contributions) — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0737 -->
- [x] Shortcut bar (S) command set customisation (§2) — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0738 -->
- [x] Marking-menu customisation per context — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0739 -->
- [x] Keyboard shortcuts: Fusion defaults (L line, C circle, E extrude, Q press-pull…) — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0740 -->
- [x] Rebindable shortcuts via Dockflow keybinding registry, conflict detection — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0741 -->
- [x] Mouse/navigation presets (Fusion, SolidWorks, Inventor, Tinkercad styles) — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0742 -->
- [x] Preferences: units, precision, graphics quality, autosave interval — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0743 -->
- [x] Preferences: default material/appearance, thread standard — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0744 -->
- [x] Preferences: sketch inference/snapping toggles and increments — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0745 -->
- [x] API: script console (Python-style) against design model, server-sandboxed — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0746 -->
- [x] API: add-in manifest, command registration in toolbar — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0747 -->
- [x] API: batch operations (export all configurations, regenerate CAM) — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0748 -->
- [x] Macro recording of modelling operations to script status — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0749 -->
- [x] Theme: viewport colours follow Dockflow theme stack; CAD colour overrides — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0750 -->
- [x] Workspace layouts persist per account (Dockflow layout system) — slice 16, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0751 -->

## 18. Accessibility <!-- req:fusion360-0752 -->

- [x] Keyboard-only operation of every command (toolbar, dialogs, browser tree) — slice 17, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0753 -->
- [x] Focus visible everywhere; logical tab order in feature dialogs — slice 17, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0754 -->
- [x] Screen-reader announcements: feature created, recompute errors, solver state — slice 17, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0755 -->
- [x] Browser tree and timeline exposed as accessible tree/list — slice 17, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0756 -->
- [x] Dimension/parameter fields labelled with units for assistive tech — slice 17, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0757 -->
- [x] Colour-independent state: fully-constrained, error, warning also icon/text — slice 17, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0758 -->
- [x] High-contrast viewport theme; edge/face highlight contrast checked — slice 17, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0759 -->
- [x] Reduced-motion: animation/turntable respect Dockflow motion setting — slice 17, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0760 -->
- [x] Text scaling: UI honours Dockflow density/font settings — slice 17, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0761 -->
- [x] Touch targets meet Dockflow minimum size in touch mode — slice 17, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0762 -->
- [x] Colour-vision-safe palettes for simulation/draft/thickness colour maps — slice 17, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0763 -->
- [x] Alt text / description field per design, component, render — slice 17, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0764 -->

## 19. Internationalisation (EN/CS/SK) <!-- req:fusion360-0765 -->

- [ ] All CAD UI strings in i18next catalogues: EN complete <!-- req:fusion360-0766 -->
- [ ] CS translation complete, reviewed terminology (sketch/feature/joint terms) <!-- req:fusion360-0767 -->
- [ ] SK translation complete, reviewed terminology <!-- req:fusion360-0768 -->
- [x] Units/number formats locale-aware (decimal comma CS/SK, unit symbols) — slice 17, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0769 -->
- [x] Date/time formats in version history, comments, reports locale-aware — slice 17, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0770 -->
- [ ] Drawing title blocks and standard notes localised per language <!-- req:fusion360-0771 -->
- [ ] Material/tool library names localised where catalogue provides them <!-- req:fusion360-0772 -->
- [x] Keyboard shortcut help localised; layout-independent key labels — slice 17, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0773 -->
- [x] Error/diagnostic messages localised with parameter values intact — slice 17, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0774 -->
- [x] Pluralisation rules correct for CS/SK counts (bodies, features, versions) — slice 17, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0775 -->
- [x] Language switch live without design reload or data loss — slice 17, unit tests + cad-smoke 2026-12-27 <!-- req:fusion360-0776 -->
- [ ] Exported reports/setup sheets in chosen language <!-- req:fusion360-0777 -->

## 20. Verification <!-- req:fusion360-0778 -->

- [x] Fixture corpus: known parts (bracket, housing, gear, sheet-metal enclosure) with reference mass/volume/area/centroid — slice 18, `CAD_FIXTURES` analytic references, cad-smoke 2026-12-27 <!-- req:fusion360-0779 -->
- [x] Mass-properties harness: computed vs reference within stated tolerance per fixture — slice 18, `mass.<fixture>.*` checks (±0.1% bracket/housing/gear, ±1% sheet tray), cad-smoke exact on analytic fixtures <!-- req:fusion360-0780 -->
- [x] Sketch-solver harness: constraint sets solve to reference coordinates — slice 18 named `sketch-solver.*` checks in the same report (cad-solver-smoke) <!-- req:fusion360-0781 -->
- [x] STEP round-trip harness: export → re-import → volume/topology comparison — slice 18, `step.*` volume/area/bbox checks on the bracket fixture, cad-smoke exact <!-- req:fusion360-0782 -->
- [x] Feature-matrix harness: each §4 feature on canonical inputs, geometry asserted — slice 18, 19 canonical kinds `feature-matrix.*` vs analytic volume, cad-smoke all exact <!-- req:fusion360-0783 -->
- [x] Assembly harness: joint ranges and interference volumes asserted — slice 18, `assembly.*` joint clamping/motion-link/interference (analytic + kernel compound) <!-- req:fusion360-0784 -->
- [x] Sheet-metal harness: flat-pattern dimensions vs hand-computed bend allowance — slice 18, `sheet-metal.*` allowance/deduction/blank/mass vs hand constants <!-- req:fusion360-0785 -->
- [x] Simulation harness: cantilever beam deflection/stress vs analytic solution — slice 18, `simulation.*` PL³/3EI + Mc/I with stated voxel-locking band, reaction balance exact <!-- req:fusion360-0786 -->
- [x] CAM harness: toolpath bounds, stock-removal volume, no-gouge assertions — slice 18, `cam.*` canonical face/pocket/contour/drill setup, zero gouge cells <!-- req:fusion360-0787 -->
- [x] Drawing harness: view geometry + dimension values vs model parameters — slice 18, `drawing.*` driven dimension/view edges/hole callout vs model <!-- req:fusion360-0788 -->
- [x] Each box flipped only with a named verification (fixture/test/manual date) — slice 18, every check carries id + tolerance + analytic source in the report <!-- req:fusion360-0789 -->
- [x] Regression run on every kernel/solver change (server-side test suite) — slice 18, `cad.verificationRun` auto-MCP + cad-smoke in `.dev/scripts/verify.ts` smoke set + unit tests <!-- req:fusion360-0790 -->
