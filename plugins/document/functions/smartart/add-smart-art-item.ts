import { type DocumentSmartArt, SAMPLE_ICONS } from './smartart-model';
import { withItems } from './with-items';

export function addSmartArtItem(
  graphic: DocumentSmartArt,
  afterIndex = graphic.items.length - 1,
  text = '',
): DocumentSmartArt {
  const items = [...graphic.items];
  const at = Math.min(items.length, Math.max(0, afterIndex + 1));
  const level = items[Math.max(0, at - 1)]?.level ?? 0;
  items.splice(at, 0, {
    id: `item-${Date.now().toString(36)}-${items.length}`,
    text,
    level,
    iconId: SAMPLE_ICONS[items.length % SAMPLE_ICONS.length] ?? '',
  });
  return withItems(graphic, items);
}
