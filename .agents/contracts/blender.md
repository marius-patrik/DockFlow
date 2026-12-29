# 3D Model (Blender) — panel contract

Status: partial (PRD §5.18). Panel id `blender`, component
`src/panels/BlenderPanel.tsx`. Blender parity checklist
[`../requirements/blender.md`](../requirements/blender.md) carries 731
compound boxes, flipping only when every clause in a box verifies;
parity work is deferred behind the client-working freeze.

## Purpose

A Blender-parity 3D editor inside the Dockflow shell: modelling,
sculpting, shading, animation, simulation and rendering for anyone,
with heavy evaluation on the server and the client as viewport and
controls.

## Behaviour

- WebGPU viewport with object and edit modes; server mesh operators;
  modifier and constraint stacks evaluated server-side.
- Curve, metaball, text, NURBS-surface, lattice, volume and
  point-cloud objects; sculpt and paint modes with a full brush
  system; UV unwrapping and editing.
- Shading and materials with a shader node graph, texture paint and
  baking, geometry nodes, particles and hair, rigid-body physics.
- Rigging and armature, animation (actions, F-curves, NLA, drivers,
  shape keys), grease pencil, motion tracking and masking, a video
  sequencer.
- Rendering and compositor settings with pass catalogues; scripting
  and add-ons through a sandboxed Python-subset interpreter.
- Tools live in the global toolbar, menus, keybindings and omnibar
  contributions; the panel body stays content-focused. The panel
  renders its own toolbar only when the global toolbar is unplaced.

## API / data

- tRPC router `blender` (`src/server/blender.ts` plus the
  `src/server/blender-*.ts` procedure modules), session-gated and
  owner-scoped; every procedure is auto-projected as an MCP tool, so
  agents drive the same operations as the UI.
- Scenes persist per account in Postgres (`blender_scenes`,
  `src/db/tables/blender-scenes.ts`) with a localStorage mirror; the
  newer copy wins on sign-in.
- Mesh, modifier, physics and render evaluation runs server-side;
  the client sends edits and renders results.

## Configuration

- No dedicated `settings.yaml` section today; scene, workspace and
  tool state persist with the scene and per account.
- Shell-wide keys (density, motion, icon sizes, toolbar placement)
  apply to this panel like every other. A new key lands only with a
  live consumer in this panel — a setting that changes nothing is a
  bug.

## Invariants

- Server evaluation is authoritative: the viewport shows the
  evaluated result, never a client-side approximation presented as
  final.
- A parity box flips only on end-to-end verification of every clause.
- Panel failure stays inside its error boundary; corrupt saved
  layouts skip unknown panels instead of breaking the shell.
- Human and agent paths share procedures, permissions and
  confirmation gates.

## Verification

- `.dev/scripts/blender-smoke.ts` exercises procedures and MCP projection;
  unit tests run under `bun test ./.dev/tests/unit`.
- The signed-in client smoke renders the panel with a clean console.
- UI changes carry screenshots; behaviour changes flip the matching
  requirements box in the same change.

## Links

- PRD §5.18: [`../PRD.md`](../PRD.md)
- Requirements: [`../requirements/blender.md`](../requirements/blender.md)
- Plan: [`../notes/plans/blender-editor.md`](../notes/plans/blender-editor.md)
  (slice plans alongside it: `blender-animation.md`,
  `blender-armature.md`, `blender-geometry-nodes.md`,
  `blender-grease-pencil.md`, `blender-node-groups.md`,
  `blender-particles.md`, `blender-physics.md`,
  `blender-world-light.md`)
- Decisions: [`../decisions/0022-parity-checklists.md`](../decisions/0022-parity-checklists.md),
  [`../decisions/0017-server-processing-client-frontend.md`](../decisions/0017-server-processing-client-frontend.md),
  [`../decisions/0028-entire-app-api-as-mcp.md`](../decisions/0028-entire-app-api-as-mcp.md)
