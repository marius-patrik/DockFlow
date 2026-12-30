import { makeSlideShape, type SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import type { ShowInkStroke } from '@dockflow/plugin-slide/functions/slide-show';

/** Keep ink: strokes become freeform-ish line shapes recorded on the
 * slide as ink shapes via name marker; discard returns deck unchanged. */
export function keepShowInk(deck: SlideDeck, strokes: ShowInkStroke[]): SlideDeck {
  if (!strokes.length) return deck;
  return {
    ...deck,
    slides: deck.slides.map((slide, i) => {
      const mine = strokes.filter((s) => s.slideIndex === i && s.points.length > 1);
      if (!mine.length) return slide;
      const shapes = mine.map((stroke, k) => {
        const xs = stroke.points.map((p) => p.x);
        const ys = stroke.points.map((p) => p.y);
        const base = slide.shapes[0];
        return makeSlideShape({
          ...base,
          id: `show-ink-${i}-${k}-${stroke.points.length}`,
          kind: 'ink' as const,
          name: `Show ink (${stroke.tool})`,
          text: '',
          role: 'none' as const,
          x: Math.min(...xs) * deck.widthIn,
          y: Math.min(...ys) * deck.heightIn,
          w: Math.max(0.1, (Math.max(...xs) - Math.min(...xs)) * deck.widthIn),
          h: Math.max(0.1, (Math.max(...ys) - Math.min(...ys)) * deck.heightIn),
          fill: 'transparent',
          lineColor: stroke.color,
          inkTool: stroke.tool,
          inkPoints: stroke.points.map((p) => ({
            x: p.x * deck.widthIn,
            y: p.y * deck.heightIn,
            pressure: 0.5,
            tiltX: 0,
            tiltY: 0,
            t: 0,
          })),
        });
      });
      return { ...slide, shapes: [...slide.shapes, ...shapes].slice(0, 500) };
    }),
  };
}
