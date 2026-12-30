import { normalizeTextObject } from './normalize-text-object';
import { type DocumentTextObject, WORDART_GALLERY } from './text-object-types';

export function applyWordArtStyle(object: DocumentTextObject, styleId: string): DocumentTextObject {
  const style = WORDART_GALLERY.find((item) => item.id === styleId) ?? WORDART_GALLERY[0]!;
  return normalizeTextObject({
    ...object,
    kind: 'wordart',
    wordArtStyle: style.id,
    ...style.object,
  });
}
