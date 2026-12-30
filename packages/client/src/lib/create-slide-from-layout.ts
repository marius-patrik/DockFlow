import {
  makeSlideShape,
  newSlideId,
  type Slide,
  type SlideDeck,
  type SlideLayout,
  type SlideShape,
  type SlideTheme,
  slideSchema,
} from '@dockflow/plugin-slide/functions/slide-model';

function placeholder(
  role: SlideShape['role'],
  text: string,
  box: [number, number, number, number],
  fontSize: number,
  theme: SlideTheme,
  align: SlideShape['align'] = 'left',
): SlideShape {
  return makeSlideShape({
    kind: 'text',
    role,
    name: role === 'title' ? 'Title' : 'Body',
    x: box[0],
    y: box[1],
    w: box[2],
    h: box[3],
    text,
    fontSize,
    bold: role === 'title',
    color: theme.text,
    fontFamily: role === 'title' ? theme.headingFont : theme.bodyFont,
    align,
  });
}

/** Fresh slide in `layout`, themed, scaled from 16:9 authoring size. */
export function createSlideFromLayout(
  layout: SlideLayout,
  deck: Pick<SlideDeck, 'widthIn' | 'heightIn' | 'theme'>,
): Slide {
  const theme = deck.theme;
  const sx = deck.widthIn / 13.333;
  const sy = deck.heightIn / 7.5;
  const scale = (s: SlideShape): SlideShape => ({
    ...s,
    x: s.x * sx,
    y: s.y * sy,
    w: s.w * sx,
    h: s.h * sy,
  });
  const title = (text: string, box: [number, number, number, number], size = 40) =>
    placeholder('title', text, box, size, theme);
  const body = (text: string, box: [number, number, number, number]) =>
    placeholder('body', text, box, 24, theme);
  const shapes: SlideShape[] = ((() => {
    switch (layout) {
      case 'title':
        return [
          placeholder('title', 'Click to add title', [1.2, 2.4, 10.9, 1.6], 54, theme, 'center'),
          placeholder('body', 'Click to add subtitle', [2.2, 4.2, 8.9, 1], 28, theme, 'center'),
        ];
      case 'section':
        return [
          makeSlideShape({
            kind: 'rect',
            name: 'Section band',
            x: 0,
            y: 2.9,
            w: 13.333,
            h: 1.9,
            fill: theme.accent,
          }),
          placeholder('title', 'Section title', [0.9, 3.25, 11.5, 1.2], 44, {
            ...theme,
            text: '#ffffff',
          }),
        ];
      case 'two-content':
        return [
          title('Click to add title', [0.7, 0.5, 11.9, 1.1]),
          body('Click to add text', [0.7, 1.9, 5.8, 4.5]),
          body('Click to add text', [6.85, 1.9, 5.8, 4.5]),
        ];
      case 'comparison':
        return [
          title('Click to add title', [0.7, 0.5, 11.9, 1.1]),
          body('Click to add text', [0.7, 1.7, 5.8, 0.7]),
          body('Click to add text', [0.7, 2.6, 5.8, 3.8]),
          body('Click to add text', [6.85, 1.7, 5.8, 0.7]),
          body('Click to add text', [6.85, 2.6, 5.8, 3.8]),
        ];
      case 'content-caption':
        return [
          title('Caption title', [0.7, 0.6, 3.3, 1], 32),
          body('Click to add caption text', [0.7, 1.8, 3.3, 4]),
          makeSlideShape({
            kind: 'rect',
            role: 'content',
            name: 'Content placeholder',
            x: 4.4,
            y: 0.6,
            w: 8.2,
            h: 5.4,
            fill: '#e5e7eb',
            text: 'Content',
            align: 'center',
            valign: 'middle',
            color: '#6b7280',
          }),
        ];
      case 'title-vertical-text':
        return [
          title('Click to add title', [0.7, 0.5, 11.9, 1.1]),
          {
            ...body('Click to add text', [5.4, 1.9, 2.5, 4.5]),
            textDirection: 'rotate90' as const,
          },
        ];
      case 'vertical-title-text':
        return [
          {
            ...title('Click to add title', [0.7, 2.2, 2.5, 3], 40),
            textDirection: 'rotate270' as const,
          },
          body('Click to add text', [3.6, 1.9, 9, 4.5]),
        ];
      case 'title-only':
        return [title('Click to add title', [0.7, 0.5, 11.9, 1.1])];
      case 'blank':
        return [];
      case 'picture-caption':
        return [
          makeSlideShape({
            kind: 'rect',
            role: 'content',
            name: 'Picture placeholder',
            x: 0.7,
            y: 0.6,
            w: 8.2,
            h: 5.4,
            fill: '#e5e7eb',
            text: 'Picture',
            align: 'center',
            valign: 'middle',
            color: '#6b7280',
          }),
          title('Caption title', [9.3, 0.6, 3.3, 1], 32),
          body('Click to add caption text', [9.3, 1.8, 3.3, 4]),
        ];
      default:
        return [
          title('Click to add title', [0.7, 0.5, 11.9, 1.1]),
          body('Click to add text', [0.7, 1.9, 11.9, 4.5]),
        ];
    }
  })() ?? [])!;
  return slideSchema.parse({
    id: newSlideId(),
    background: theme.background,
    layout,
    shapes: shapes.map(scale),
  });
}
