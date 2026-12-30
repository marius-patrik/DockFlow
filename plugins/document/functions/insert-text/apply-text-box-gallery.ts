import { newTextObjectId } from './new-text-object-id';
import { normalizeTextObject } from './normalize-text-object';
import { type DocumentTextObject, TEXT_BOX_GALLERY } from './text-object-types';

export function applyTextBoxGallery(id: string): DocumentTextObject {
  const entry = TEXT_BOX_GALLERY.find((item) => item.id === id) ?? TEXT_BOX_GALLERY[0]!;
  return normalizeTextObject({ id: newTextObjectId('textbox'), kind: 'textbox', ...entry.object });
}
