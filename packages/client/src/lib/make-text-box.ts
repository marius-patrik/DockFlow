import { SLIDE_FONT_SIZE } from '@dockflow/plugin-slide/functions/slide-font';
import {
  makeSlideShape,
  type SlideDeck,
  type SlideShape,
} from '@dockflow/plugin-slide/functions/slide-model';

/* ---------------- Text box / WordArt ---------------- */

export function makeTextBox(vertical: boolean, deck: SlideDeck): SlideShape {
  return makeSlideShape({
    kind: 'text',
    name: vertical ? 'Vertical text box' : 'Text box',
    x: 2,
    y: 2,
    w: vertical ? 1 : 4,
    h: vertical ? 4 : 1,
    text: 'Text',
    fontSize: SLIDE_FONT_SIZE.heading,
    color: deck.theme.text,
    fontFamily: deck.theme.bodyFont,
    textDirection: vertical ? 'stacked' : 'horizontal',
  });
}
