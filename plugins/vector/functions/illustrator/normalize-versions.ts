import type { DocumentVersion } from './lifecycle-templates';
import { newId, normalizeDocument } from './model';

export function normalizeVersions(input: unknown): DocumentVersion[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter(
      (v): v is DocumentVersion =>
        !!v && typeof v === 'object' && !!(v as DocumentVersion).document,
    )
    .slice(0, 50)
    .map((v) => ({
      id: typeof v.id === 'string' ? v.id : newId('version'),
      label: typeof v.label === 'string' ? v.label.slice(0, 120) : 'Version',
      savedAt: typeof v.savedAt === 'number' ? v.savedAt : 0,
      document: normalizeDocument(v.document),
    }));
}
