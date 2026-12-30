import { SLIDE_FONT_SIZE } from '@dockflow/plugin-slide/functions/slide-font';
import {
  makeSlideShape,
  type SlideDeck,
  type SlideShape,
} from '@dockflow/plugin-slide/functions/slide-model';
import { renderField } from './render-field';

export function makeFieldShape(
  kind: 'dateTime' | 'slideNumber',
  deck: SlideDeck,
  opts: {
    format?: string;
    language?: string;
    calendar?: SlideShape['fieldCalendar'];
    autoUpdate?: boolean;
  } = {},
): SlideShape {
  const shape = makeSlideShape({
    kind: 'text',
    name: kind === 'dateTime' ? 'Date field' : 'Slide number',
    x: kind === 'dateTime' ? 0.7 : deck.widthIn - 1.7,
    y: deck.heightIn - 0.6,
    w: kind === 'dateTime' ? 3 : 1,
    h: 0.4,
    fontSize: SLIDE_FONT_SIZE.caption,
    color: deck.theme.text,
    fontFamily: deck.theme.bodyFont,
    align: kind === 'dateTime' ? 'left' : 'right',
    fieldKind: kind,
    fieldFormat: opts.format ?? 'dmy',
    fieldLanguage: opts.language ?? 'en',
    fieldCalendar: opts.calendar ?? 'gregory',
    fieldAutoUpdate: opts.autoUpdate ?? true,
  });
  return { ...shape, text: renderField(shape, 0, deck.slides.length) };
}
