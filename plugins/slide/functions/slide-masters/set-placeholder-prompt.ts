import type { SlideDeck } from '../slide-model';
import { mapLayout } from './map-layout';

export function setPlaceholderPrompt(
  deck: SlideDeck,
  masterId: string,
  layoutId: string,
  placeholderId: string,
  prompt: string,
): SlideDeck {
  return mapLayout(deck, masterId, layoutId, (layout) => ({
    ...layout,
    placeholders: layout.placeholders.map((p) =>
      p.id === placeholderId ? { ...p, prompt: prompt.slice(0, 300) } : p,
    ),
  }));
}
