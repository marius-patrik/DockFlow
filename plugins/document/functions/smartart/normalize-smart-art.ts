import { iconDefinition } from '../icon-definition';
import { clamp } from './clamp';
import { sampleSmartArtItems } from './sample-smart-art-items';
import { smartArtLayout } from './smart-art-layout';
import {
  type DocumentSmartArt,
  SAMPLE_ICONS,
  SMARTART_COLOUR_SCHEMES,
  SMARTART_STYLES,
  type SmartArtItem,
  type SmartArtStyle,
} from './smartart-model';

export function normalizeSmartArt(input: unknown): DocumentSmartArt {
  const raw = (input ?? {}) as Partial<DocumentSmartArt>;
  const layoutId = smartArtLayout(String(raw.layoutId ?? 'vertical-list')).id;
  const rawItems = Array.isArray(raw.items) ? raw.items.slice(0, 60) : [];
  const seen = new Set<string>();
  let items: SmartArtItem[] = rawItems.map((entry, index) => {
    const item = (entry ?? {}) as Partial<SmartArtItem>;
    let id = String(item.id ?? `item-${index + 1}`).slice(0, 64) || `item-${index + 1}`;
    while (seen.has(id)) id = `${id}-2`;
    seen.add(id);
    return {
      id,
      text: String(item.text ?? '').slice(0, 500),
      level: Math.round(clamp(item.level, 0, 2, 0)),
      iconId: iconDefinition(String(item.iconId ?? SAMPLE_ICONS[index % SAMPLE_ICONS.length])).id,
    };
  });
  if (items.length === 0) items = sampleSmartArtItems(layoutId);
  items[0] = { ...items[0]!, level: 0 };
  // Levels never jump more than one deeper than the previous item.
  for (let i = 1; i < items.length; i += 1) {
    if (items[i]!.level > items[i - 1]!.level + 1) {
      items[i] = { ...items[i]!, level: items[i - 1]!.level + 1 };
    }
  }
  return {
    layoutId,
    items,
    widthCm: clamp(raw.widthCm, 4, 40, 15),
    heightCm: clamp(raw.heightCm, 3, 40, 8.5),
    colourSchemeId: SMARTART_COLOUR_SCHEMES.some((s) => s.id === raw.colourSchemeId)
      ? String(raw.colourSchemeId)
      : 'colourful',
    styleId: SMARTART_STYLES.includes(raw.styleId as SmartArtStyle)
      ? (raw.styleId as SmartArtStyle)
      : 'polished',
    altText: String(raw.altText ?? '').slice(0, 500),
  };
}
