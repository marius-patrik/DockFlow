import type { ResizeMode } from '@dockflow/plugin-slide/functions/slide-design';
import { type SlideDeck, type SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

/** Resize the deck; maximize scales content to fill, fit scales + centres. */
export function resizeDeck(
  deck: SlideDeck,
  widthIn: number,
  heightIn: number,
  mode: ResizeMode,
): SlideDeck {
  const w = Math.min(30, Math.max(1, widthIn));
  const h = Math.min(30, Math.max(1, heightIn));
  const sx = w / deck.widthIn;
  const sy = h / deck.heightIn;
  const scale = mode === 'maximize' ? Math.max(sx, sy) : mode === 'fit' ? Math.min(sx, sy) : 1;
  const offsetX = mode === 'none' ? 0 : (w - deck.widthIn * scale) / 2;
  const offsetY = mode === 'none' ? 0 : (h - deck.heightIn * scale) / 2;
  const scaleShape = (s: SlideShape): SlideShape => ({
    ...s,
    x: s.x * scale + offsetX,
    y: s.y * scale + offsetY,
    w: s.w * scale,
    h: s.h * scale,
    fontSize: Math.min(400, Math.max(6, s.fontSize * scale)),
  });
  return {
    ...deck,
    widthIn: w,
    heightIn: h,
    slides: deck.slides.map((slide) => ({ ...slide, shapes: slide.shapes.map(scaleShape) })),
  };
}
