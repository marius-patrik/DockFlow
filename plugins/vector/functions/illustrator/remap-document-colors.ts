import { mapDocumentColors } from './map-document-colors';
import type { VectorDocument } from './model';

/** Replace exact colours per a mapping (Recolor Artwork assign tab). */
export function remapDocumentColors(
  doc: VectorDocument,
  mapping: Record<string, string>,
): VectorDocument {
  const lower = Object.fromEntries(Object.entries(mapping).map(([k, v]) => [k.toLowerCase(), v]));
  return mapDocumentColors(doc, (color) => lower[color.toLowerCase()] ?? color);
}
