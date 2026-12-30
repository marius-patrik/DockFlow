import {
  makeSlideShape,
  type SlideDeck,
  type SlideShape,
} from '@dockflow/plugin-slide/functions/slide-model';

export function makePicturePlaceholder(deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>): SlideShape {
  return makeSlideShape({
    kind: 'image',
    name: 'Picture placeholder',
    x: deck.widthIn / 2 - 2.5,
    y: deck.heightIn / 2 - 1.8,
    w: 5,
    h: 3.6,
    picturePlaceholder: true,
    text: 'Click to add picture',
  });
}
