import { fitPictureSize } from './fit-picture-size';
import { makeSlideShape, type SlideDeck, type SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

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
