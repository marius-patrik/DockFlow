import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { patchBodyLevel } from './slide-view-patch-body-level';

export function outlineDemote(
  deck: SlideDeck,
  slideIndex: number,
  shapeId: string,
  lineIndex: number,
): SlideDeck {
  return patchBodyLevel(deck, slideIndex, shapeId, lineIndex, 1);
}
