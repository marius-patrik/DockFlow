import type { DocumentSmartArt } from './smartart-model';
import { withItems } from './with-items';

/** Promote (level-1) / demote (level+1); first item stays at level 0. */
export function setSmartArtItemLevel(
  graphic: DocumentSmartArt,
  index: number,
  level: number,
): DocumentSmartArt {
  return withItems(
    graphic,
    graphic.items.map((item, i) => (i === index ? { ...item, level } : item)),
  );
}
