/** Declaration part 1: re-exports the canonical per-function modules
 * so there is one grease-pencil implementation, not a copy. */
export { createGreasePencil } from './create-grease-pencil';
export type {
  GreasePencilBrush,
  GreasePencilBrushSettings,
  GreasePencilSculptBrush,
} from './grease-pencil-catalogue';
export { GREASE_PENCIL_BRUSHES, GREASE_PENCIL_CATALOGUE } from './grease-pencil-catalogue';
export { normalizeGreasePencils } from './normalize-grease-pencils';
