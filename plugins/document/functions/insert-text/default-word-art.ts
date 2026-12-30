import { applyWordArtStyle } from './apply-word-art-style';
import { newTextObjectId } from './new-text-object-id';
import { normalizeTextObject } from './normalize-text-object';
import type { DocumentTextObject } from './text-object-types';

export function defaultWordArt(textValue = 'WordArt'): DocumentTextObject {
  return applyWordArtStyle(
    normalizeTextObject({ id: newTextObjectId('wordart'), kind: 'wordart', text: textValue }),
    'blue-gradient',
  );
}
