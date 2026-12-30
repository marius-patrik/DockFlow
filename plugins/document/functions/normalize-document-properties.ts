import { type DocumentProperties, PROPERTY_FIELDS } from './backstage';
import { isRecord } from './backstage-is-record';
import { emptyDocumentProperties } from './empty-document-properties';

export function normalizeDocumentProperties(value: unknown): DocumentProperties {
  const out = emptyDocumentProperties();
  if (!isRecord(value)) return out;
  for (const field of PROPERTY_FIELDS) {
    const raw = value[field];
    if (typeof raw === 'string') out[field] = raw;
  }
  return out;
}
