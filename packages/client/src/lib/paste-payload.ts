import type {
  PasteMode,
  PasteResult,
  SlideClipboardPayload,
} from '@dockflow/plugin-slide/functions/slide-clipboard';
import { SLIDE_FONT_SIZE } from '@dockflow/plugin-slide/functions/slide-font';
import {
  makeSlideShape,
  newSlideId,
  type SlideDeck,
  type SlideShape,
} from '@dockflow/plugin-slide/functions/slide-model';
import { remapShapeToTheme } from './remap-shape-to-theme';
import { shapeToSvgPicture } from './shape-to-svg-picture';
import { freshShape } from './slide-clipboard-fresh-shape';
import { sameColour } from './slide-clipboard-same-colour';
import { slideToSvgPicture } from './slide-to-svg-picture';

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
