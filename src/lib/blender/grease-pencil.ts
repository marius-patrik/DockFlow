/** Grease Pencil engine (slice 32, §14): data-blocks, brushes,
 * drawing/eraser/sculpt/paint strokes, layers, materials,
 * keyframes + interpolation + onion skinning, modifiers, shader
 * effects, SVG/convert. Pure + deterministic; contract
 * docs/plans/blender-grease-pencil.md. */

export type {
  GreasePencilBrush,
  GreasePencilBrushSettings,
  GreasePencilSculptBrush,
} from './grease-pencil/part-01';
/** Split into declaration parts under ./grease-pencil/ so no single file is a god-file. */
export {
  createGreasePencil,
  defaultGreasePencilMaterial,
  GREASE_PENCIL_BRUSHES,
  GREASE_PENCIL_CATALOGUE,
  keyframeAt,
  lineArtStrokes,
  normalizeGreasePencils,
} from './grease-pencil/part-01';
export type {
  GreasePencilEvaluation,
  GreasePencilOperator,
  GreasePencilOperatorOptions,
  GreasePencilOperatorResult,
} from './grease-pencil/part-02';
export {
  captureStroke,
  evaluateGreasePencil,
  greasePencilMesh,
  pressureFactor,
} from './grease-pencil/part-02';
export { applyGreasePencilOperator, strokesToSvg, svgToStrokes } from './grease-pencil/part-03';
