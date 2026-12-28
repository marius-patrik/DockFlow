/**
 * PCB 3D viewer scene engine (slice 11, docs/plans/kicad-editor.md §6):
 * pure board → 3D scene compilation. The substrate is extruded from the
 * Edge.Cuts outline, copper/silk/paste become thin surface boxes, and each
 * footprint becomes a component body (courtyard footprint, height estimated
 * from the library id, overridable per reference) or a missing-model
 * placeholder. Bottom-side parts hang below the board. The same scene
 * feeds the panel's orbit canvas, collision/clearance checks, measurement,
 * and glTF / VRML export — one evaluated form, no second geometry path.
 */

/** Split into declaration parts under ./view3d/ so no single file is a god-file. */
export {
  DEFAULT_PRESENTATION,
  normalizePresentation,
  MASK_COLOURS,
  componentHeight,
  boardOutline,
  buildBoardScene,
  componentCollisions,
  crossProbeTarget,
  exportBoardStep,
  measure3d,
  PRESET_VIEWS,
} from './view3d/part-01';
export type {
  SceneBox,
  View3dOptions,
  View3dPresentation,
  BoardScene,
  Collision,
  ExportStepOptions,
  PresetView,
} from './view3d/part-01';
export { exportGltf, exportVrml } from './view3d/part-02';
export type { Vec3 } from './model-mesh';
