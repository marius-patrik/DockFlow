/** Grease Pencil engine (slice 32, §14): data-blocks, brushes,
 * drawing/eraser/sculpt/paint strokes, layers, materials,
 * keyframes + interpolation + onion skinning, modifiers, shader
 * effects, SVG/convert. Pure + deterministic; contract
 * .agents/requirements/blender-grease-pencil.md. */

export { applyGreasePencilOperator } from './grease-pencil/apply-grease-pencil-operator';
export { captureStroke } from './grease-pencil/capture-stroke';
export { createGreasePencil } from './grease-pencil/create-grease-pencil';
export { evaluateGreasePencil } from './grease-pencil/evaluate-grease-pencil';
export type {
  GreasePencilFillOptions,
  GreasePencilFillResult,
} from './grease-pencil/flood-fill';
export { floodFillGreasePencilRegion } from './grease-pencil/flood-fill';
export type { GreasePencilBrush } from './grease-pencil/grease-pencil-catalogue';
export {
  GREASE_PENCIL_BRUSHES,
  GREASE_PENCIL_CATALOGUE,
} from './grease-pencil/grease-pencil-catalogue';
export { greasePencilMesh } from './grease-pencil/grease-pencil-mesh';
export type {
  GreasePencilOperator,
  GreasePencilOperatorOptions,
} from './grease-pencil/grease-pencil-operator-types';
export { normalizeGreasePencils } from './grease-pencil/normalize-grease-pencils';
export { pressureFactor } from './grease-pencil/pressure-factor';
export { svgToStrokes } from './grease-pencil/svg-to-strokes';
export {
  applyGreasePencilTexture,
  greasePencilTextureFactor,
  normalizeGreasePencilTexture,
  sampleGreasePencilTexture,
} from './grease-pencil/texture-sample';
