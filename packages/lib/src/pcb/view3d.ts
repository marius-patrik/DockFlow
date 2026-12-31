/**
 * PCB 3D viewer scene engine (slice 11, .agents/plans/kicad-editor.md §6):
 * pure board → 3D scene compilation. The substrate is extruded from the
 * Edge.Cuts outline, copper/silk/paste become thin surface boxes, and each
 * footprint becomes a component body (courtyard footprint, height estimated
 * from the library id, overridable per reference) or a missing-model
 * placeholder. Bottom-side parts hang below the board. The same scene
 * feeds the panel's orbit canvas, collision/clearance checks, measurement,
 * and glTF / VRML export — one evaluated form, no second geometry path.
 */

/** Split into declaration parts under ./view3d/ so no single file is a god-file. */
export { boardOutline } from '@dockflow/lib/pcb/view3d/board-outline';
export { buildBoardScene } from '@dockflow/lib/pcb/view3d/build-board-scene';
export { componentCollisions } from '@dockflow/lib/pcb/view3d/component-collisions';
export { componentHeight } from '@dockflow/lib/pcb/view3d/component-height';
export { crossProbeTarget } from '@dockflow/lib/pcb/view3d/cross-probe-target';
export { exportBoardStep } from '@dockflow/lib/pcb/view3d/export-board-step';
export { exportGltf } from '@dockflow/lib/pcb/view3d/export-gltf';
export { exportVrml } from '@dockflow/lib/pcb/view3d/export-vrml';
export { measure3d } from '@dockflow/lib/pcb/view3d/measure3d';
export { normalizePresentation } from '@dockflow/lib/pcb/view3d/normalize-presentation';
export type {
  PresetView,
  SceneBox,
  View3dPresentation,
} from '@dockflow/lib/pcb/view3d/view3d-types';
export { MASK_COLOURS, PRESET_VIEWS } from '@dockflow/lib/pcb/view3d/view3d-types';
