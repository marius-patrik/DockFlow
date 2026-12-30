/**
 * Document evaluation (parity §11/§12/§14/§16/§17): flatten groups, symbol
 * instances, brush strokes and width profiles into renderable
 * path/shape/text nodes, carrying clipping polygons and opacity-mask
 * shapes alongside. The renderer, SVG export and Expand Appearance
 * all consume this one evaluated form, so they cannot diverge.
 */

export { applyIsolationEdit } from './evaluate/apply-isolation-edit';
export { evaluateDocument } from './evaluate/evaluate-document';
/** Split into declaration parts under ./evaluate/ so no single file is a god-file. */
export type { EvaluatedNode, MaskShape } from './evaluate/evaluate-types';
export { expandAppearance } from './evaluate/expand-appearance';
export { expandSymbolInstance } from './evaluate/expand-symbol-instance';
export type { IsolationKind } from './evaluate/isolation-kind';
