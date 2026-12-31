import { normalizeDocumentShape } from './normalize-document-shape';
import type { DocumentShape } from './shapes';

/** Change shape (or convert an icon to a shape) keeping text/format. */
export function changeShape(shape: DocumentShape, shapeId: string): DocumentShape {
  return normalizeDocumentShape({ ...shape, kind: 'shape', shapeId, styleId: shape.styleId });
}
