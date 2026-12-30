import { normalizeDocumentShape } from './normalize-document-shape';
import type { DocumentShape } from './shapes';

export function defaultDocumentIcon(iconId = 'check'): DocumentShape {
  return normalizeDocumentShape({ kind: 'icon', shapeId: iconId, widthCm: 2, heightCm: 2 });
}
