import type { DocumentVersion } from './lifecycle-templates';
import { newId, normalizeDocument, type VectorDocument } from './model';

export function addVersion(
  versions: DocumentVersion[],
  doc: VectorDocument,
  label: string,
  now = Date.now(),
  cap = 50,
): DocumentVersion[] {
  return [
    {
      id: newId('version'),
      label: label.slice(0, 120) || 'Version',
      savedAt: now,
      document: normalizeDocument(structuredClone(doc)),
    },
    ...versions,
  ].slice(0, cap);
}
