import { newTextObjectId } from './new-text-object-id';
import { normalizeTextObject } from './normalize-text-object';
import type { DocumentTextObject } from './text-object-types';

export function defaultSignatureLine(): DocumentTextObject {
  return normalizeTextObject({
    id: newTextObjectId('signature'),
    kind: 'signature',
    widthCm: 10,
    heightCm: 4,
    fillKind: 'none',
    outlineWidthPt: 0,
    text: '',
  });
}
