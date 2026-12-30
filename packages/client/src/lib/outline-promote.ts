import type { SlideDeck } from './slide-model';
import { patchBodyLevel } from './slide-view-patch-body-level';

export function outlinePromote(
  deck: SlideDeck,
  slideIndex: number,
  shapeId: string,
  lineIndex: number,
): SlideDeck {
  return patchBodyLevel(deck, slideIndex, shapeId, lineIndex, -1);
}
