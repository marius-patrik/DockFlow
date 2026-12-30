import { normalizeTextObject } from './normalize-text-object';
import type { DocumentTextObject } from './text-object-types';

/** Convert an embedded object to another type, keeping its payload. */
export function convertEmbeddedObject(
  object: DocumentTextObject,
  objectType: string,
): DocumentTextObject {
  return normalizeTextObject({ ...object, kind: 'object', objectType });
}
