import type { TemplateDef } from './lifecycle-templates';
import { normalizeDocument, type VectorDocument } from './model';

/** Instantiate a template: fresh copy, template itself untouched. */
export function instantiateTemplate(
  template: TemplateDef,
  name?: string | undefined,
): VectorDocument {
  const doc = normalizeDocument(structuredClone(template.document));
  doc.name = name?.slice(0, 200) || template.name;
  doc.metadata.title = doc.name;
  return doc;
}
