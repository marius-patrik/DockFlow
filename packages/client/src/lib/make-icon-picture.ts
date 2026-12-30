import { ICON_PICTURES } from '@dockflow/plugin-slide/functions/slide-insert';
import {
  makeSlideShape,
  type SlideDeck,
  type SlideShape,
} from '@dockflow/plugin-slide/functions/slide-model';

export function makeIconPicture(
  id: string,
  deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>,
): SlideShape | null {
  const icon = ICON_PICTURES.find((i) => i.id === id);
  if (!icon) return null;
  return makeSlideShape({
    kind: 'image',
    name: icon.title,
    x: deck.widthIn / 2 - 0.9,
    y: deck.heightIn / 2 - 0.9,
    w: 1.8,
    h: 1.8,
    imageDataUrl: icon.dataUrl,
    altText: icon.title,
  });
}
