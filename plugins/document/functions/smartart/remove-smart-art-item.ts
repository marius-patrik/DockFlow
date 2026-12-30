import { normalizeSmartArt } from './normalize-smart-art';
import type { DocumentSmartArt } from './smartart-model';
import { withItems } from './with-items';

export function removeSmartArtItem(graphic: DocumentSmartArt, index: number): DocumentSmartArt {
  if (graphic.items.length <= 1) return normalizeSmartArt(graphic);
  return withItems(
    graphic,
    graphic.items.filter((_, i) => i !== index),
  );
}
