# Parity status inventories <!-- req:parity-status-0001 -->

Slice-by-slice live-feature inventories for the parity programmes. <!-- req:parity-status-0002 -->
Binding rule stays in `.agents/AGENTS.md`: parity means every checklist
box in `.agents/requirements/` checked + verified. Keep current same-change.
**Status (2026-12-29): parity deferred** under the freeze until PLAN
TODO is zero and the maintainer has tested the client; inventories below are
BACKLOG reference, not the current queue. Counts measured 2026-12-29.

- Office parity: Sheet (Excel), Slide (PowerPoint), Document (Word) feature <!-- req:parity-status-0003 -->
  checklists in `.agents/requirements/` — parity means every box checked + verified.
  Document content controls (§11) live 2026-12-28: 10 kinds, properties, design mode, XML mapping pane, protection plugin (legacy form-field live verification pending; `.agents/requirements/document-content-controls.md`).
- DB programme (the actual database, not the editor): `.agents/requirements/database.md` (191 items, 93 checked / 98 open measured 2026-12-30; <!-- req:parity-status-0004 -->
  DB wiring BACKLOG after TODO zero — foundations for workspaces/
  migrations/backup/audit/outbox/blobs landed, wiring + verification open).
  KiCad PCB designer parity likewise: `.agents/requirements/kicad.md` (533 items, 457 checked / 76 open),
  contract `.agents/plans/kicad-editor.md`; approved stack Clipper2, custom
  router, ngspice, three.js/OCCT. Schematic + PCB sub-editors live
  (`packages/client/src/lib/kicad/`, s-expression round-trip, ERC/DRC, manufacturing
  outputs, calculators, board setup/stackup/net classes + expanded DRC,
  placement align/distribute/arrange/arrays + properties/swap/groups/halos, 3D viewer scene/collision/
glTF/VRML, symbol + footprint editors: wizards/checkers/pad arrays, SPICE simulation via ngspice 42 in ~/workspace/tools/ngspice, manufacturing outputs: fab presets/IPC-2581/ODB++/plots/drawings/job sets, import/export: Eagle/EasyEDA/gEDA/PADS/netlist + DXF/STEP/IDF/SVG with conversion reports, libraries/content manager, sandboxed Python scripting + plugins + headless CLI, customisation/keymaps/themes/accessibility, round-trip/verification harness, project lifecycle wizard/save/autosave/legacy/snapshots, schematic fields/variants/preset BOM, zones/keepouts/copper fill, board graphics/outline/dimensions/barcodes/tables/origins, schematic selection/find/block/inspector/history, schematic symbols chooser/multi-unit/De Morgan/properties/pin-table, schematic wiring routes/buses/labels/net colours, schematic hierarchy sheets/pins/project nets/intersheet refs, board sync forward/back annotation + cross-probing, project home recent/tree/gallery/title-block, schematic canvas pan/zoom-to-cursor/grid/snap-override/cursor/rulers, schematic clipboard copy/cut/paste-special + drag-keep-connections, routing remainder: predefined-size pickers/via shove/snap-optimize toggles/V mid-route via/net colour+isolated/skew tuning), `kicad.*` auto-MCP; <!-- req:parity-status-0005 -->
  `.dev/scripts/kicad-smoke.ts`.
  Blender 3D parity likewise: `.agents/requirements/blender.md` (733 items, 1 checked / 732 open),
  contract `.agents/plans/blender-editor.md`; slices 1–28 live 2026-12-27:
  mesh operators (bevel/loop-cut/bisect/knife), modifier + constraint
  stacks, curve/metaball/text/surface/lattice/empty/light/camera/speaker/volume/point-cloud objects, sculpt mode (30 brushes, stroke methods/jitter/lazy mouse, mask/face-sets/paint/hide/trim incl. lasso, filters, voxel remesh, dyntopo split/collapse, multires, radial/tile symmetry + lock), vertex/weight paint (blend modes, vertex groups, palettes), brush assets + texture-masked brushes + falloff/pressure curve editors + F modal sizing, UV unwrapping/editing (seam unfold, smart/projections/lightmap/follow-quads, island pack/edit, multiple maps, glTF TEXCOORD_0), materials (data-blocks/slots/face assignment, full Principled BSDF, library, preview, glTF KHR extensions), shader nodes (60+ catalogue, graph operators, deterministic evaluation driving Principled/viewport/glTF), image data-blocks + texture paint slots (generated/uploaded/packed images, channel layer stack, UV painting, glTF baseColorTexture), baking (14 types UV-space, BVH shadow/AO, selected-to-active/cage/UDIM, bake-all), shader node groups (typed interface, create-from-selection, nested flattening, JSON append/link), world + light shader nodes (world data-blocks/active world/mist, Background/Sky/volume, Light Path ray split, Emission/Light Falloff/IES node lights, viewport + bake environment), geometry nodes core (node-group data-blocks + geometryNodes modifier with exposed inputs, 56-node catalogue, point/face/instance fields, distribute/instance/realize, named attributes + spreadsheet + warnings), particles & hair core (per-object emitter/hair systems, seeded emission, Newtonian/keyed physics, children/kink, groom brushes, bake, convert curves/point-cloud), grease pencil core (slice 36 §14: layered keyframed strokes, draw/fill/erase/edit operators, materials, onion skinning, interpolation, convert curve/mesh, glTF ribbon fallback; sculpt/modifiers/FX/line-art/SVG-PDF slice 37)
  — all server-side (`packages/client/src/lib/blender/`), viewport echo + glTF
  export applied, auto-MCP.
  Fusion 360 CAD parity likewise: `.agents/requirements/fusion360.md` (751 items, 628 checked / 123 open),
  contract `.agents/plans/fusion360-editor.md`. Slice 3: solid core in
  OCCT worker (primitives/revolve/fillet/chamfer/shell/draft/
  hole/mirror/patterns/scale/move), parameters+expressions resolved,
  timeline suppress/reorder, feature error states keep previous body.
  Slices 4-6: sweep/loft/coil/pipe/split, construction geometry, surfaces,
  sheet metal, assemblies (components/external+derive, 7 joint types,
  motion links, interference/clearance/BOM), history/configurations,
  materials/appearance, simulation, generative SIMP outcomes, CAM
  setups/tools/2D+3D/turning/probing/additive/cutting/inspection/
  simulation/posts, drawings, render/animation, electronics, customisation, accessibility/i18n, verification harness, documents/projects templates/library/properties/settings/recovery, versioning/branching/merge/reference-pins, collaboration, import STEP/IGES/DXF/SVG/STL/OBJ/PLY/3MF base features + standard parts, export STEP AP203/214/242 XCAF names/colours + IGES/STL/3MF/OBJ/glTF/USD/PLY, selection/batch, BOM/parameters/reports, viewport, sketch geometry + hosts/roles/text/projection/dimensions/glyphs/inference, hole/thread + dress-up depth, patterns/mirror, surfaces creation+boundary (slice 32, 535/718). Bodies/components (§4, `agent/cad-33-bodies`): many bodies per component (New Body = compound solids, kernel per-body split), per-body name/material/properties, body↔component conversion, active-component feature stamping, ground/rigid groups, independent component origins (`cad.bodies.*`, BodiesSection). Custom LM solver in place; planegcs adoption is PLAN BACKLOG.
- **Code quality (binding):** DRY; self-explanatory names <!-- req:parity-status-0006 -->
  — a function is named for exactly what it does, no vague
  `handle/process/do/getData/utils` names; **one function per file, file
  named same as the function** (kebab-case file, e.g. `parse-css-color.ts`
  exports `parseCssColor`); **no generic `utils`/`helpers`/`misc`/`common`
  files** — a helper lives in a file named after itself, grouped by domain
  folder when needed; clean minimal code, delete dead code instead of
  commenting it out. Pragmatic exceptions (documented, not loopholes):
  React component files (one component + its private subcomponents/props),
  type/interface-only files, constants/registries/schemas (settings, theme
  vars, DB schema, shell elements), barrel re-exports during migration, and
  vendor/generated code (shadcn ui, Hairline, React Bits). New code follows
  the rule immediately; existing multi-function files are split
  incrementally per `.agents/requirements/code-quality.md` — never grow them.
- **Lint/format/typecheck are gates, not suggestions:** Biome (format + <!-- req:parity-status-0007 -->
  lint, tightened rules in `biome.json`) and `tsc --noEmit` run in
  `bun run verify`; a change is not done until format, lint, typecheck and
  build pass. Warnings introduced by your change are yours to fix.
