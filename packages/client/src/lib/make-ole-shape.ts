import { SLIDE_FONT_SIZE } from './slide-font';
import { makeSlideShape, type SlideDeck, type SlideShape } from './slide-model';

export function makeOleShape(
  program: string,
  source: string,
  displayAsIcon: boolean,
  deck: SlideDeck,
): SlideShape {
  return makeSlideShape({
    kind: 'text',
    name: program || 'Object',
    x: 4,
    y: 2.5,
    w: 4,
    h: 1.6,
    align: 'center',
    valign: 'middle',
    fontSize: SLIDE_FONT_SIZE.small,
    color: deck.theme.text,
    fill: '#f1f5f9',
    lineColor: '#94a3b8',
    text: displayAsIcon ? `▣ ${program || source}` : program || source,
    oleProgram: program,
    oleSource: source,
    oleDisplayAsIcon: displayAsIcon,
  });
}
