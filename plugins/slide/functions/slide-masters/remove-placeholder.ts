import type { SlideDeck } from '../slide-model';
import { mapLayout } from './map-layout';

export function removePlaceholder(
  deck: SlideDeck,
  masterId: string,
  layoutId: string,
  placeholderId: string,
): SlideDeck {
  return mapLayout(deck, masterId, layoutId, (layout) => ({
    ...layout,
    placeholders: layout.placeholders.filter((p) => p.id !== placeholderId),
  }));
}
