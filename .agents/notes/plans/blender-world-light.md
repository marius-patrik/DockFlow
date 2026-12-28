# Blender parity slice 26 — world + light shader nodes (§8)

Status: implemented 2026-12-27 (see `.agents/notes/plans/blender-editor.md` slice 26). No new
dependencies; no profile special cases. Stacked on slice 25
(node groups), so merging lands slices 25+26.

## Contract

- Scene document gains world data-blocks: `worlds: BlenderWorld[]`
  plus `activeWorldId` (both absent on older scenes; the active
  world is the first world when the id is missing/dangling).
  `BlenderWorld = { id, name, fakeUser, useNodes, color, strength,
  nodeTree?, mist }` where `color` is linear RGB, `strength` scales
  the background, and `mist = { use, start, depth, height, falloff }`
  (falloff `quadratic|linear|inverseQuadratic`) is the world mist
  pass settings. Multiple worlds per scene; exactly one is active.
- A world node tree is an ordinary shader tree whose output node is
  `worldOutput` (Surface + Volume shader inputs). The `background`
  node (Color + Strength inputs, Background shader output) is the
  world surface closure; sky/environment/procedural textures, mix/
  add shader, volume closures and node groups compose exactly as in
  material trees. `useNodes=false` evaluates `color × strength`.
- Light objects gain node shading: `BlenderLight.useNodes` +
  `nodeTree` whose output node is `lightOutput` (Surface). The
  surface closure's emission colour × strength is the light colour
  and energy multiplier; `useNodes=false` keeps colour/energy.
- New catalogue nodes: `worldOutput`, `background`, `lightOutput`,
  `lightFalloff` (Strength + Smooth inputs; Quadratic / Linear /
  Constant outputs, evaluated at the shading sample distance:
  constant = strength, linear = strength/(d+smooth),
  quadratic = strength/(d²+smooth), d clamped ≥ 0.01), and
  `iesTexture` (Vector input, Fac output; `mode` internal/external
  + `filepath` props — internal evaluates a deterministic
  downward-lobe profile from the vector's angle to straight down,
  external records the profile path and evaluates the same profile
  until an IES file parser lands).
- Evaluation: `evaluateWorld(document, sample)` returns
  `{ worldId, color, strength, radiance, volumeColor,
  volumeDensity, mistFactor }` for a view direction; the shading
  sample gains `distance` and ray-path fields (`rayType`
  camera/shadow/diffuse/glossy/reflection/transmission/singular,
  `rayLength`, `rayDepth`, `diffuseDepth`, `glossyDepth`,
  `transparentDepth`, `transmissionDepth`) so the Light Path node
  answers for the actual ray — world graphs can split camera vs
  shadow/diffuse backgrounds with Mix Shader as in Blender.
  `evaluateLight(object, sample)` returns effective
  `{ color, energy, useNodes }`. Node groups expand inside world
  and light trees through the same `expandShaderTree`.
- Consumers: the viewport background + hemisphere light follow the
  evaluated active world (camera ray, upward direction); baking's
  environment colour/indirect term samples the active world by
  surface normal instead of the fixed gradient (gradient remains
  the no-world fallback).
- Operators (auto-MCP): `blender.worlds` (list + active + evaluated
  summary), `blender.worldOperator` (`create`, `duplicate`,
  `rename`, `delete` — deleting the active world activates the
  next, the last world is refused — `setActive`, `toggleFakeUser`,
  `purgeUnused` keeping active + fake-user worlds, `update`
  colour/strength/useNodes/mist, `treeOperator` any slice-22 graph
  operator except reset, `resetTree` reseeds Background →
  World Output from colour/strength), `blender.worldEvaluate`
  (direction + ray type + distance), `blender.lightEvaluate`
  (object + distance). Light tree edits ride the existing
  `updateLight` document save plus `blender.lightTreeOperator`
  (graph operators + reset to Emission → Light Output seeded from
  colour/energy).
- Persistence: `worlds`/`activeWorldId` ride in the scene document
  JSON; `documentInput` zod accepts them bounded (≤64 worlds);
  light `useNodes`/`nodeTree` accepted in the light input schema.
  Normalisation is junk-tolerant: duplicate ids dropped, names
  uniquified, dangling active id repaired, mist/strength clamped,
  trees normalised with the group set so group instances keep
  links.
- Panel: World & light shader section in the 3D Model sidebar —
  world picker (active marker), create/duplicate/delete/fake-user/
  purge, colour + strength + use-nodes, mist controls, evaluated
  radiance/volume readout for camera vs shadow ray, node list with
  add/remove for the world tree; when a light is selected, its
  use-nodes toggle, evaluated colour/energy readout at a chosen
  distance, and light node list with add/remove.

## Honest partials

- Canvas drag-link editing remains (node list + link pickers, as
  slices 22/25); world/light trees edit through the same machinery.
- IES external files record the path; parsing real IES photometric
  files remains. Internal profile is a deterministic lobe.
- World volume evaluates to density/colour readouts and the bake
  indirect term; volumetric path tracing remains (§15 render).
- Mist settings persist and evaluate to a factor; the mist render
  pass remains (§15).
