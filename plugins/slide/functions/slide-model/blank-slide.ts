import { SLIDE_FONT_SIZE } from '../slide-font';
import { makeSlideShape } from './make-slide-shape';
import { newSlideId } from './new-slide-id';
import { type Slide, slideSchema } from './part-02';

export function blankSlide(title = 'Click to add title'): Slide {
  return slideSchema.parse({
    id: newSlideId(),
    shapes: [
      makeSlideShape({
        kind: 'text',
        role: 'title',
        name: 'Title',
        x: 0.7,
        y: 0.5,
        w: 11.9,
        h: 1.1,
        text: title,
        fontSize: SLIDE_FONT_SIZE.title,
        bold: true,
      }),
      makeSlideShape({
        kind: 'text',
        role: 'body',
        name: 'Body',
        x: 0.7,
        y: 1.9,
        w: 11.9,
        h: 4.5,
        text: 'Click to add text',
        fontSize: SLIDE_FONT_SIZE.heading,
        color: '#333333',
      }),
    ],
  });
}
