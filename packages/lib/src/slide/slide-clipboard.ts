import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { SLIDE_FONT_SIZE } from '@dockflow/lib/slide/slide-font';
import {
  makeSlideShape,
  newSlideId,
  type Slide,
  type SlideDeck,
  type SlideShape,
  type SlideTheme,
  slideSchema,
  slideShapeSchema,
  slideThemeSchema,
} from '@dockflow/lib/slide/slide-model';
import { z } from 'zod';

/** Slide clipboard engine (PowerPoint Home §2.1): payloads, Paste
 * Special modes, Format Painter, copy-as-picture and pane history.
 * Pure and shared by the panel and the server `presentations.paste`
 * procedure, so paste processing is identical everywhere. */

export const slideClipboardPayloadSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('shapes'),
    shapes: z.array(slideShapeSchema).min(1).max(500),
    theme: slideThemeSchema.prefault({}),
  }),
  z.object({
    kind: z.literal('slides'),
    slides: z.array(slideSchema).min(1).max(500),
    theme: slideThemeSchema.prefault({}),
  }),
  z.object({ kind: z.literal('text'), text: z.string().max(100_000) }),
]);
export type SlideClipboardPayload = z.infer<typeof slideClipboardPayloadSchema>;

export type PasteMode = 'keep-source' | 'destination-theme' | 'picture' | 'unformatted-text';
export const PASTE_MODES: PasteMode[] = [
  'keep-source',
  'destination-theme',
  'picture',
  'unformatted-text',
];

export const MARKER = 'dockflow-slide-clipboard:';

export function serializeClipboardPayload(payload: SlideClipboardPayload): string {
  return MARKER + JSON.stringify(payload);
}

export function parseClipboardPayload(text: string): SlideClipboardPayload | null {
  if (!text.startsWith(MARKER)) return null;
  try {
    const parsed = slideClipboardPayloadSchema.safeParse(JSON.parse(text.slice(MARKER.length)));
    return parsed.success ? parsed.data : null;
  } catch (error) {
    ignoreCaughtError(
      'parse slide clipboard payload',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return null;
  }
}

export function shapesPayload(shapes: SlideShape[], theme: SlideTheme): SlideClipboardPayload {
  return { kind: 'shapes', shapes: shapes.map((s) => ({ ...s })), theme: { ...theme } };
}

export function slidesPayload(slides: Slide[], theme: SlideTheme): SlideClipboardPayload {
  return {
    kind: 'slides',
    slides: slides.map((s) => ({ ...s, shapes: s.shapes.map((sh) => ({ ...sh })) })),
    theme: { ...theme },
  };
}

const sameColour = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Remap exact source-theme colours/fonts onto the destination theme
 * (Paste Special → Use Destination Theme). */
export function remapShapeToTheme(
  shape: SlideShape,
  source: SlideTheme,
  destination: SlideTheme,
): SlideShape {
  const colour = (value: string) =>
    sameColour(value, source.text)
      ? destination.text
      : sameColour(value, source.accent)
        ? destination.accent
        : sameColour(value, source.background)
          ? destination.background
          : value;
  return {
    ...shape,
    color: colour(shape.color),
    fill: colour(shape.fill),
    lineColor: colour(shape.lineColor),
    fontFamily:
      shape.fontFamily === source.headingFont
        ? destination.headingFont
        : shape.fontFamily === source.bodyFont
          ? destination.bodyFont
          : shape.fontFamily,
    chart: shape.chart
      ? {
          ...shape.chart,
          series: shape.chart.series.map((s) => ({ ...s, color: colour(s.color) })),
        }
      : shape.chart,
  };
}

const escapeXml = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

/** Render a shape as a standalone SVG picture shape (Copy as Picture /
 * Paste Special → Picture). Geometry is inches at 96dpi. */
export function shapeToSvgPicture(shape: SlideShape): SlideShape {
  const w = Math.max(1, Math.round(shape.w * 96));
  const h = Math.max(1, Math.round(shape.h * 96));
  const fill = shape.fill === 'transparent' ? 'none' : shape.fill;
  const stroke = shape.lineColor === 'transparent' ? 'none' : shape.lineColor;
  const body =
    shape.kind === 'ellipse'
      ? `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2 - 1}" ry="${h / 2 - 1}" fill="${fill}" stroke="${stroke}" stroke-width="${shape.lineWidth}"/>`
      : shape.kind === 'line'
        ? `<line x1="0" y1="${h / 2}" x2="${w}" y2="${h / 2}" stroke="${stroke === 'none' ? shape.color : stroke}" stroke-width="${shape.lineWidth}"/>`
        : `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" fill="${fill}" stroke="${stroke}" stroke-width="${shape.lineWidth}"/>`;
  const text = shape.text
    ? `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" dominant-baseline="middle" font-family="${escapeXml(shape.fontFamily)}" font-size="${shape.fontSize}" font-weight="${shape.bold ? 'bold' : 'normal'}" font-style="${shape.italic ? 'italic' : 'normal'}" fill="${shape.color}">${escapeXml(shape.text.split('\n')[0] ?? '')}</text>`
    : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}${text}</svg>`;
  return makeSlideShape({
    kind: 'image',
    name: `Picture of ${shape.name || shape.kind}`,
    x: shape.x,
    y: shape.y,
    w: shape.w,
    h: shape.h,
    rotation: shape.rotation,
    opacity: shape.opacity,
    altText: shape.altText || shape.text,
    imageDataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
  });
}

export function slideToSvgPicture(slide: Slide, deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>) {
  const w = Math.round(deck.widthIn * 96);
  const h = Math.round(deck.heightIn * 96);
  const parts = slide.shapes
    .filter((s) => !s.hidden)
    .map((s) => {
      const x = Math.round(s.x * 96);
      const y = Math.round(s.y * 96);
      const sw = Math.round(s.w * 96);
      const sh = Math.round(s.h * 96);
      const fill = s.fill === 'transparent' ? 'none' : s.fill;
      const text = s.text
        ? `<text x="${x + 8}" y="${y + s.fontSize}" font-family="${escapeXml(s.fontFamily)}" font-size="${s.fontSize}" font-weight="${s.bold ? 'bold' : 'normal'}" fill="${s.color}">${escapeXml(s.text.split('\n')[0] ?? '')}</text>`
        : '';
      return `<rect x="${x}" y="${y}" width="${sw}" height="${sh}" fill="${fill}"/>${text}`;
    })
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${slide.background}"/>${parts}</svg>`;
  return makeSlideShape({
    kind: 'image',
    name: 'Picture of slide',
    x: 1,
    y: 1,
    w: deck.widthIn - 2,
    h: deck.heightIn - 2,
    imageDataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
  });
}

export interface PasteResult {
  deck: SlideDeck;
  slideIndex: number;
  selectedShapeId: string | null;
}

const freshShape = (shape: SlideShape, offset: number): SlideShape => ({
  ...shape,
  id: newSlideId(),
  role: 'none',
  x: shape.x + offset,
  y: shape.y + offset,
});

/** Apply a clipboard payload to a deck (Paste / Paste Special). Slides
 * insert after the current slide; shapes land on the current slide. */
export function pastePayload(
  deck: SlideDeck,
  slideIndex: number,
  payload: SlideClipboardPayload,
  mode: PasteMode = 'keep-source',
): PasteResult {
  const index = Math.min(Math.max(0, slideIndex), deck.slides.length - 1);
  if (payload.kind === 'slides' && mode !== 'picture' && mode !== 'unformatted-text') {
    const slides = payload.slides.map((slide) => ({
      ...slide,
      id: newSlideId(),
      background:
        mode === 'destination-theme' && sameColour(slide.background, payload.theme.background)
          ? deck.theme.background
          : slide.background,
      shapes: slide.shapes.map((shape) => ({
        ...(mode === 'destination-theme'
          ? remapShapeToTheme(shape, payload.theme, deck.theme)
          : shape),
        id: newSlideId(),
      })),
    }));
    return {
      deck: {
        ...deck,
        slides: [...deck.slides.slice(0, index + 1), ...slides, ...deck.slides.slice(index + 1)],
      },
      slideIndex: index + 1,
      selectedShapeId: null,
    };
  }
  const shapes: SlideShape[] =
    payload.kind === 'text' || mode === 'unformatted-text'
      ? [
          makeSlideShape({
            kind: 'text',
            name: 'Pasted text',
            x: 1,
            y: 1,
            w: Math.min(8, deck.widthIn - 2),
            h: 1.5,
            text:
              payload.kind === 'text'
                ? payload.text
                : payload.kind === 'shapes'
                  ? payload.shapes
                      .map((s) => s.text)
                      .filter(Boolean)
                      .join('\n')
                  : payload.slides
                      .flatMap((s) => s.shapes.map((sh) => sh.text))
                      .filter(Boolean)
                      .join('\n'),
            fontFamily: deck.theme.bodyFont,
            fontSize: SLIDE_FONT_SIZE.heading,
            color: deck.theme.text,
          }),
        ]
      : payload.kind === 'slides'
        ? payload.slides.map((slide) => slideToSvgPicture(slide, deck))
        : payload.shapes.map((shape) =>
            mode === 'picture'
              ? { ...shapeToSvgPicture(shape), x: shape.x + 0.3, y: shape.y + 0.3 }
              : freshShape(
                  mode === 'destination-theme'
                    ? remapShapeToTheme(shape, payload.theme, deck.theme)
                    : shape,
                  0.3,
                ),
          );
  if (shapes.length === 0) return { deck, slideIndex: index, selectedShapeId: null };
  return {
    deck: {
      ...deck,
      slides: deck.slides.map((slide, i) =>
        i === index ? { ...slide, shapes: [...slide.shapes, ...shapes] } : slide,
      ),
    },
    slideIndex: index,
    selectedShapeId: shapes[shapes.length - 1]?.id ?? '',
  };
}

/** Format Painter: the formatting half of a shape. */
export type SlideFormatPaint = Pick<
  SlideShape,
  | 'fontFamily'
  | 'fontSize'
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'baseline'
  | 'baselineOffsetPct'
  | 'highlight'
  | 'charSpacingPt'
  | 'caps'
  | 'equalizeHeight'
  | 'textShadow'
  | 'textOutline'
  | 'textGlow'
  | 'textReflection'
  | 'textRotation3d'
  | 'kerning'
  | 'ligatures'
  | 'numberForm'
  | 'numberSpacing'
  | 'stylisticSet'
  | 'lineHeight'
  | 'color'
  | 'fill'
  | 'lineColor'
  | 'lineWidth'
  | 'dash'
  | 'opacity'
  | 'align'
  | 'valign'
>;

export function captureFormat(shape: SlideShape): SlideFormatPaint {
  const {
    fontFamily,
    fontSize,
    bold,
    italic,
    underline,
    strike,
    baseline,
    baselineOffsetPct,
    highlight,
    charSpacingPt,
    caps,
    equalizeHeight,
    textShadow,
    textOutline,
    textGlow,
    textReflection,
    textRotation3d,
    kerning,
    ligatures,
    numberForm,
    numberSpacing,
    stylisticSet,
    lineHeight,
    color,
    fill,
    lineColor,
    lineWidth,
    dash,
    opacity,
    align,
    valign,
  } = shape;
  return {
    fontFamily,
    fontSize,
    bold,
    italic,
    underline,
    strike,
    baseline,
    baselineOffsetPct,
    highlight,
    charSpacingPt,
    caps,
    equalizeHeight,
    textShadow,
    textOutline,
    textGlow,
    textReflection,
    textRotation3d,
    kerning,
    ligatures,
    numberForm,
    numberSpacing,
    stylisticSet,
    lineHeight,
    color,
    fill,
    lineColor,
    lineWidth,
    dash,
    opacity,
    align,
    valign,
  };
}

export function applyFormat(shape: SlideShape, paint: SlideFormatPaint): SlideShape {
  return { ...shape, ...paint };
}

export function clipboardPreview(payload: SlideClipboardPayload): string {
  if (payload.kind === 'text') return payload.text.slice(0, 80) || 'Text';
  if (payload.kind === 'slides') {
    const title = payload.slides[0]?.shapes.find((s) => s.role === 'title')?.text;
    return `${payload.slides.length} slide${payload.slides.length === 1 ? '' : 's'}${title ? `: ${title.slice(0, 48)}` : ''}`;
  }
  const first = payload.shapes[0];
  return `${payload.shapes.length} shape${payload.shapes.length === 1 ? '' : 's'}: ${(first?.text || first?.name || first?.kind || '').slice(0, 48)}`;
}

export const CLIPBOARD_HISTORY_LIMIT = 24;

/** Newest first, exact duplicates collapse, capped like the Office pane. */
export function pushClipboardHistory(
  history: SlideClipboardPayload[],
  payload: SlideClipboardPayload,
): SlideClipboardPayload[] {
  const key = serializeClipboardPayload(payload);
  return [payload, ...history.filter((item) => serializeClipboardPayload(item) !== key)].slice(
    0,
    CLIPBOARD_HISTORY_LIMIT,
  );
}

/** Move a block of slides (thumbnail multi-select drag) preserving order. */
export function moveSlides(deck: SlideDeck, indexes: number[], target: number): SlideDeck {
  const moving = [...new Set(indexes)].sort((a, b) => a - b);
  if (moving.length === 0) return deck;
  const block = moving
    .map((i) => deck.slides[i])
    .filter((slide): slide is NonNullable<(typeof deck.slides)[number]> => slide !== undefined);
  const rest = deck.slides.filter((_, i) => !moving.includes(i));
  const before = moving.filter((i) => i < target).length;
  const insertAt = Math.min(Math.max(0, target - before), rest.length);
  return {
    ...deck,
    slides: [...rest.slice(0, insertAt), ...block, ...rest.slice(insertAt)],
  };
}
