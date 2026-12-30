import { normalizeTextObject } from './normalize-text-object';
import type { DocumentTextObject } from './text-object-types';

export function signSignatureLine(
  object: DocumentTextObject,
  signedName: string,
  at: Date = new Date(),
): DocumentTextObject {
  return normalizeTextObject({
    ...object,
    signedName: signedName.trim().slice(0, 200),
    signedAt: signedName.trim() ? at.toISOString() : null,
  });
}
