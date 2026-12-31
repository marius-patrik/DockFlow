import type { DocumentSmartArt } from './smartart-model';
import { withItems } from './with-items';

export function setSmartArtItemText(
  graphic: DocumentSmartArt,
  index: number,
  text: string,
): DocumentSmartArt {
  return withItems(
    graphic,
    graphic.items.map((item, i) => (i === index ? { ...item, text } : item)),
  );
}
