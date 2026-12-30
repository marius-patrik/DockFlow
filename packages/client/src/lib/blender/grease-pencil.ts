/** Grease Pencil engine (slice 32, §14): data-blocks, brushes,
 * drawing/eraser/sculpt/paint strokes, layers, materials,
 * keyframes + interpolation + onion skinning, modifiers, shader
 * effects, SVG/convert. Pure + deterministic; contract
 * .agents/requirements/blender-grease-pencil.md. */

export type { GreasePencilBrush } from '@dockflow/plugin-3d/functions/grease-pencil/part-01';
/** Split into declaration parts under ./grease-pencil/ so no single file is a god-file. */
export {
  createGreasePencil,
  GREASE_PENCIL_BRUSHES,
  GREASE_PENCIL_CATALOGUE,
  normalizeGreasePencils,
} from '@dockflow/plugin-3d/functions/grease-pencil/part-01';
export type {
  GreasePencilOperator,
  GreasePencilOperatorOptions,
} from '@dockflow/plugin-3d/functions/grease-pencil/part-02';
export {
  captureStroke,
  evaluateGreasePencil,
  greasePencilMesh,
  pressureFactor,
} from '@dockflow/plugin-3d/functions/grease-pencil/part-02';
export { applyGreasePencilOperator } from '@dockflow/plugin-3d/functions/grease-pencil/part-03';
export { svgToStrokes } from '@dockflow/plugin-3d/functions/grease-pencil/svg-to-strokes';
