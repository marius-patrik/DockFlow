import { normalizeDocumentShape } from './normalize-document-shape';
import type { DocumentShape } from './shapes';

export function defaultDocumentShape(shapeId = 'rounded-rectangle'): DocumentShape {
  return normalizeDocumentShape({ kind: 'shape', shapeId });
}
