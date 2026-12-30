import {
  makeSlideShape,
  type SlideDeck,
  type SlideShape,
} from '@dockflow/plugin-slide/functions/slide-model';
import { fitPictureSize } from './fit-picture-size';

export function makePictureShape(
  dataUrl: string,
  name: string,
  natural: { w: number; h: number },
  deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>,
  index = 0,
): SlideShape {
  return makeSlideShape({
    kind: 'image',
    name: name || 'Picture',
    ...fitPictureSize(natural, deck, index),
    imageDataUrl: dataUrl,
    altText: name || '',
  });
}
