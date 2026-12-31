/** Declaration part 2: re-exports the canonical per-function modules
 * so there is one grease-pencil implementation, not a copy. */
export { captureStroke } from './capture-stroke';
export { evaluateGreasePencil } from './evaluate-grease-pencil';
export { greasePencilMesh } from './grease-pencil-mesh';
export type {
  GreasePencilEvaluation,
  GreasePencilOperator,
  GreasePencilOperatorOptions,
  GreasePencilOperatorResult,
} from './grease-pencil-operator-types';
export { pressureFactor } from './pressure-factor';
