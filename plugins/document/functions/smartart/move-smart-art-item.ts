import { normalizeSmartArt } from './normalize-smart-art';
import type { DocumentSmartArt } from './smartart-model';
import { withItems } from './with-items';

export function moveSmartArtItem(
  graphic: DocumentSmartArt,
  index: number,
  direction: -1 | 1,
): DocumentSmartArt {
  const target = index + direction;
  if (index < 0 || target < 0 || index >= graphic.items.length || target >= graphic.items.length) {
    return normalizeSmartArt(graphic);
  }
  const items = [...graphic.items];
  const current = items[index]!;
  items[index] = items[target]!;
  items[target] = current;
  return withItems(graphic, items);
}
