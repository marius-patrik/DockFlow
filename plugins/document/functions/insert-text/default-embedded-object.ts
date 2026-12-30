import { newTextObjectId } from './new-text-object-id';
import { normalizeTextObject } from './normalize-text-object';
import type { DocumentTextObject } from './text-object-types';

export function defaultEmbeddedObject(objectType = 'document'): DocumentTextObject {
  return normalizeTextObject({
    id: newTextObjectId('object'),
    kind: 'object',
    objectType,
    widthCm: 10,
    heightCm: 6,
    text: '',
    content: '',
  });
}
