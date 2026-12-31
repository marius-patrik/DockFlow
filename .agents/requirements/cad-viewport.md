# CAD viewport, navigation, selection — contract (Fusion parity §2, slice 24) <!-- req:cad-viewport-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:cad-viewport-0002 -->

## Scope <!-- req:cad-viewport-0003 -->

§2 top-down. The three.js viewport already orbits/pans/zooms via <!-- req:cad-viewport-0004 -->
OrbitControls; this slice makes navigation, display, section,
visibility, selection and measure first-class, persisted in the
design document (`design.viewport`) and projected through the API.

- **Camera**: standard views (front/back/left/right/top/bottom/ <!-- req:cad-viewport-0005 -->
  isometric), home view + set-home, named views (save/recall/
  update/delete), per-workspace bookmarks (design/render/animation),
  look-at direction, zoom fit / zoom to selection, perspective ↔
  orthographic with focal length, turntable + constrained orbit,
  ViewCube face/edge/corner picking (engine resolves the direction).
- **Display**: shaded / shaded-with-edges / wireframe / <!-- req:cad-viewport-0006 -->
  wireframe-with-hidden-edges, hidden-line quality, ground plane +
  shadows, background colour/gradient, grid display + spacing that
  follows zoom, origin planes/axes toggle, component colour
  cycling, per-body opacity.
- **Section**: clipping plane (axis + offset + flip), cap colour, <!-- req:cad-viewport-0007 -->
  cross-section area from the tessellated mesh (triangle/plane
  intersection segments, shoelace in plane basis).
- **Visibility**: isolate / show / hide / show-all / invert over <!-- req:cad-viewport-0008 -->
  feature + component ids.
- **Selection**: filters (bodies/faces/edges/vertices/sketches/ <!-- req:cad-viewport-0009 -->
  components/joints), click + shift add/remove semantics, window vs
  crossing box select over projected points, priority cycling over
  overlapping hits, selection sets (save/recall/add/remove),
  select-by (feature/material/colour/same-size holes/tangent faces
  as data predicates).
- **Measure/inspect**: point-point distance + delta XYZ, edge <!-- req:cad-viewport-0010 -->
  length, face (triangle) area, angle, circle diameter/radius,
  minimum distance between point sets, centre of mass + bounding
  box from the mesh, draft-angle classification, thickness estimate
  (ray-free: bbox-normalised), interference = bbox overlap volume
  between bodies (exact B-rep interference stays §8 kernel work).
- **Browser tree**: search/filter + expand/collapse-all state, <!-- req:cad-viewport-0011 -->
  rename/reorder/suppress/isolate operations as pure transforms.

Status-only, stated plainly: SpaceMouse (no WebHID 3Dconnexion <!-- req:cad-viewport-0012 -->
driver in the stack — dependency decision), lasso/paint selection,
marking menu, curvature comb/zebra, undercut analysis.

## Engine (`packages/client/src/lib/cad/viewport.ts`, pure) <!-- req:cad-viewport-0013 -->

Types in `packages/client/src/lib/cad/viewport-types.ts`; `CadDesign.viewport?: <!-- req:cad-viewport-0014 -->
CadViewportState`. Junk-tolerant `normalizeCadViewport`. Camera math
is direction/up/distance/target based so panel, server and agents
share one model; the panel maps it onto three.js cameras.

## Server (`packages/server/src/cad-viewport.ts`, auto-MCP) <!-- req:cad-viewport-0015 -->

`cad.viewport.*`: `catalogue`, `resolve` (normalise + camera pose + <!-- req:cad-viewport-0016 -->
display resolution), `namedView` (save/update/delete/recall ops on
a document), `measure` (mesh/points in → measure + inspect report),
`section` (mesh + plane → area + segment count), `selectBy`
(design + predicate → ids), `visibility` (design + op → hidden set).
Design input zod gains bounded `viewport` so panel saves keep it.

## Panel <!-- req:cad-viewport-0017 -->

**Viewport** sidebar section: standard-view + ViewCube buttons, <!-- req:cad-viewport-0018 -->
home/set-home, named views, camera mode/focal, display style,
background/grid/origin/ground toggles, section plane controls,
visibility ops, selection filter + sets, measure readout from the
recompute mesh. `CadViewport` consumes `design.viewport`: camera
pose, ortho/perspective, edges overlay, wireframe, clipping plane,
grid/origin/ground, background, opacity, colour cycling.
EN/CS/SK `cadViewport.*` strings.

No new dependencies, no profile special cases. <!-- req:cad-viewport-0019 -->
