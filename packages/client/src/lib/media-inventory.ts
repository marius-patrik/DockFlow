import type { MediaInventoryItem } from '@dockflow/plugin-slide/functions/slide-media';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { mediaSizeEstimate } from './media-size-estimate';

export function mediaInventory(deck: SlideDeck): {
  items: MediaInventoryItem[];
  totalEmbeddedBytes: number;
  linkedCount: number;
} {
  const items: MediaInventoryItem[] = [];
  deck.slides.forEach((slide, slideIndex) => {
    for (const shape of slide.shapes) {
      if (!['video', 'audio', 'cameo'].includes(shape.kind)) continue;
      items.push({
        slideIndex,
        shapeId: shape.id,
        kind: shape.kind,
        mediaKind: shape.mediaKind,
        name: shape.name || shape.kind,
        bytes: mediaSizeEstimate(shape),
        linked: shape.mediaKind === 'linked' || shape.mediaKind === 'online',
        hasCaptions: Boolean(shape.mediaCaptionsVtt.trim()),
        altText: shape.altText,
      });
    }
  });
  return {
    items,
    totalEmbeddedBytes: items.reduce((a, i) => a + i.bytes, 0),
    linkedCount: items.filter((i) => i.linked).length,
  };
}
