import { slideIcon } from '@dockflow/lib/slide/slide-illustrations/slide-icon';
import { makeSlideShape, type SlideDeck, type SlideShape } from '@dockflow/lib/slide/slide-model';

export function makeIconShape(id: string, deck: SlideDeck, color = '#2563eb'): SlideShape | null {
  const found = slideIcon(id);
  if (!found) return null;
  return makeSlideShape({
    kind: 'icon',
    name: `Icon: ${found.title}`,
    iconId: id,
    iconColor: color,
    altText: found.title,
    x: deck.widthIn / 2 - 0.75,
    y: deck.heightIn / 2 - 0.75,
    w: 1.5,
    h: 1.5,
    fill: 'transparent',
    lineColor: 'transparent',
  });
}
