import { type SlideDeck, type SlidePlaceholder, slidePlaceholderSchema } from '../slide-model';
import { mapLayout } from './map-layout';

export function movePlaceholder(
  deck: SlideDeck,
  masterId: string,
  layoutId: string,
  placeholderId: string,
  patch: Partial<Pick<SlidePlaceholder, 'x' | 'y' | 'w' | 'h' | 'fontSize' | 'align'>>,
): SlideDeck {
  return mapLayout(deck, masterId, layoutId, (layout) => ({
    ...layout,
    placeholders: layout.placeholders.map((p) =>
      p.id === placeholderId ? slidePlaceholderSchema.parse({ ...p, ...patch }) : p,
    ),
  }));
}
