import { makeSlideShape, type SlideDeck, type SlideShape } from '../slide-model';
import { smartArtLayout } from './smart-art-layout';

export function makeSmartArtShape(layoutId: string, deck: SlideDeck): SlideShape | null {
  const layout = smartArtLayout(layoutId);
  if (!layout) return null;
  return makeSlideShape({
    kind: 'smartart',
    name: `SmartArt: ${layout.title}`,
    smartArtLayout: layoutId,
    smartArtItems: [...layout.defaultItems],
    altText: layout.title,
    x: deck.widthIn / 2 - 3.5,
    y: deck.heightIn / 2 - 1.75,
    w: 7,
    h: 3.5,
    fill: 'transparent',
    lineColor: 'transparent',
  });
}
