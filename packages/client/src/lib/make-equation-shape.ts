import { linearToProfessional } from './linear-to-professional';
import { SLIDE_FONT_SIZE } from './slide-font';
import { makeSlideShape, type SlideDeck, type SlideShape } from './slide-model';

export function makeEquationShape(linear: string, deck: SlideDeck): SlideShape {
  return makeSlideShape({
    kind: 'text',
    name: 'Equation',
    x: 3,
    y: 3,
    w: 6,
    h: 1,
    align: 'center',
    fontSize: SLIDE_FONT_SIZE.subtitle,
    fontFamily: 'Cambria Math',
    color: deck.theme.text,
    equationLinear: linear,
    text: linearToProfessional(linear),
  });
}
