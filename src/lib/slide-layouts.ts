import {
  makeSlideShape,
  newSlideId,
  type Slide,
  type SlideDeck,
  type SlideLayout,
  type SlideShape,
  type SlideTheme,
  slideSchema,
  slideThemeSchema,
} from './slide-model';

/** Built-in slide layouts + themes (PowerPoint layout gallery / Design tab).
 * Layout geometry is authored for 13.333x7.5in and scaled to deck size. */

export const SLIDE_LAYOUTS: { id: SlideLayout; label: string }[] = [
  { id: 'title', label: 'Title Slide' },
  { id: 'title-content', label: 'Title and Content' },
  { id: 'two-content', label: 'Two Content' },
  { id: 'section', label: 'Section Header' },
  { id: 'title-only', label: 'Title Only' },
  { id: 'blank', label: 'Blank' },
  { id: 'comparison', label: 'Comparison' },
  { id: 'content-caption', label: 'Content with Caption' },
  { id: 'picture-caption', label: 'Picture with Caption' },
  { id: 'title-vertical-text', label: 'Title and Vertical Text' },
  { id: 'vertical-title-text', label: 'Vertical Title and Text' },
];

export const SLIDE_THEMES: SlideTheme[] = (
  [
    {
      name: 'Dockflow',
      background: '#ffffff',
      text: '#111111',
      accent: '#2563eb',
      headingFont: 'Calibri',
      bodyFont: 'Calibri',
    },
    {
      name: 'Midnight',
      background: '#0f172a',
      text: '#f8fafc',
      accent: '#38bdf8',
      headingFont: 'Calibri',
      bodyFont: 'Calibri',
    },
    {
      name: 'Warm Paper',
      background: '#faf6ef',
      text: '#292524',
      accent: '#c2410c',
      headingFont: 'Georgia',
      bodyFont: 'Georgia',
    },
    {
      name: 'Forest',
      background: '#f0fdf4',
      text: '#14532d',
      accent: '#16a34a',
      headingFont: 'Calibri',
      bodyFont: 'Calibri',
    },
    {
      name: 'Plum',
      background: '#2e1065',
      text: '#f5f3ff',
      accent: '#c084fc',
      headingFont: 'Calibri',
      bodyFont: 'Calibri',
    },
    {
      name: 'Mono',
      background: '#ffffff',
      text: '#000000',
      accent: '#000000',
      headingFont: 'Courier New',
      bodyFont: 'Courier New',
    },
  ] as const
).map((t) => slideThemeSchema.parse(t));

export const SLIDE_SIZES: { label: string; widthIn: number; heightIn: number }[] = [
  { label: 'Widescreen 16:9', widthIn: 13.333, heightIn: 7.5 },
  { label: 'Widescreen 16:10', widthIn: 10, heightIn: 6.25 },
  { label: 'Standard 4:3', widthIn: 10, heightIn: 7.5 },
  { label: 'A4 landscape', widthIn: 11.69, heightIn: 8.27 },
  { label: 'Letter landscape', widthIn: 11, heightIn: 8.5 },
  { label: 'Portrait 9:16', widthIn: 7.5, heightIn: 13.333 },
];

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
  const shapes: SlideShape[] = (() => {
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
  })();
  return slideSchema.parse({
    id: newSlideId(),
    background: theme.background,
    layout,
    shapes: shapes.map(scale),
  });
}

/** Re-layout an existing slide, carrying title/body text into the new
 * placeholders and keeping every non-placeholder shape. */
export function applyLayoutToSlide(
  slide: Slide,
  layout: SlideLayout,
  deck: Pick<SlideDeck, 'widthIn' | 'heightIn' | 'theme'>,
): Slide {
  const fresh = createSlideFromLayout(layout, deck);
  const oldTitle = slide.shapes.find((s) => s.role === 'title')?.text;
  const oldBodies = slide.shapes.filter((s) => s.role === 'body').map((s) => s.text);
  let bodyIndex = 0;
  const placeholders = fresh.shapes.map((s) => {
    if (s.role === 'title' && oldTitle) return { ...s, text: oldTitle };
    if (s.role === 'body' && oldBodies[bodyIndex]) return { ...s, text: oldBodies[bodyIndex++] };
    return s;
  });
  const kept = slide.shapes.filter((s) => s.role === 'none');
  return { ...slide, layout, shapes: [...placeholders, ...kept] };
}

/** Apply a theme deck-wide: backgrounds, placeholder text colour/fonts,
 * and the accent fill of section bands. Free shapes keep their colours. */
export function applyThemeToDeck(deck: SlideDeck, theme: SlideTheme): SlideDeck {
  return {
    ...deck,
    theme,
    slides: deck.slides.map((slide) => ({
      ...slide,
      background: theme.background,
      shapes: slide.shapes.map((s) =>
        s.role === 'title' || s.role === 'body'
          ? {
              ...s,
              color: slide.layout === 'section' && s.role === 'title' ? '#ffffff' : theme.text,
              fontFamily: s.role === 'title' ? theme.headingFont : theme.bodyFont,
            }
          : s.name === 'Section band'
            ? { ...s, fill: theme.accent }
            : s,
      ),
    })),
  };
}

/** Reset a slide to its layout defaults, preserving placeholder text. */
export function resetSlideToLayout(
  slide: Slide,
  deck: Pick<SlideDeck, 'widthIn' | 'heightIn' | 'theme'>,
): Slide {
  const reset = applyLayoutToSlide(slide, slide.layout, deck);
  return { ...reset, background: deck.theme.background };
}
