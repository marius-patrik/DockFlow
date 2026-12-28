/** Grease Pencil engine (slice 32, §14): data-blocks, brushes,
 * drawing/eraser/sculpt/paint strokes, layers, materials,
 * keyframes + interpolation + onion skinning, modifiers, shader
 * effects, SVG/convert. Pure + deterministic; contract
 * docs/plans/blender-grease-pencil.md. */

/** Split into declaration parts under ./grease-pencil/ so no single file is a god-file. */
export {
  GREASE_PENCIL_CATALOGUE,
  GREASE_PENCIL_BRUSHES,
  defaultGreasePencilMaterial,
  createGreasePencil,
  lineArtStrokes,
  normalizeGreasePencils,
  keyframeAt,
} from './grease-pencil/part-01';
export type {
  GreasePencilBrush,
  GreasePencilSculptBrush,
  GreasePencilBrushSettings,
} from './grease-pencil/part-01';
export {
  evaluateGreasePencil,
  greasePencilMesh,
  pressureFactor,
  captureStroke,
} from './grease-pencil/part-02';
export type {
  GreasePencilEvaluation,
  GreasePencilOperator,
  GreasePencilOperatorOptions,
  GreasePencilOperatorResult,
} from './grease-pencil/part-02';
export { strokesToSvg, svgToStrokes, applyGreasePencilOperator } from './grease-pencil/part-03';
