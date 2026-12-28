/**
 * Document evaluation (parity §11/§12/§14/§16/§17): flatten groups, symbol
 * instances, brush strokes and width profiles into renderable
 * path/shape/text nodes, carrying clipping polygons and opacity-mask
 * shapes alongside. The renderer, SVG export and Expand Appearance
 * all consume this one evaluated form, so they cannot diverge.
 */

/** Split into declaration parts under ./evaluate/ so no single file is a god-file. */
export type { MaskShape, EvaluatedNode } from './evaluate/part-01';
export {
  evaluateDocument,
  expandSymbolInstance,
  expandAppearance,
  applyIsolationEdit,
} from './evaluate/part-02';
export type { IsolationKind } from './evaluate/part-02';
