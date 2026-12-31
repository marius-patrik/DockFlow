import type { SlideDeck } from '@dockflow/lib/slide/slide-model';
import { patchBodyLevel } from '@dockflow/lib/slide-view-patch-body-level';

export function outlineDemote(
  deck: SlideDeck,
  slideIndex: number,
  shapeId: string,
  lineIndex: number,
): SlideDeck {
  return patchBodyLevel(deck, slideIndex, shapeId, lineIndex, 1);
}
