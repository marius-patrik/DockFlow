import type { SlideDeck } from '../slide-model';
import { effectiveAnimations } from './effective-animations';
import { mapShape } from './map-shape';
import { withAnimations } from './with-animations';

/** Copy animations between slides (same shape id or by index). */
export function copyAnimationsToSlide(
  deck: SlideDeck,
  fromIndex: number,
  toIndex: number,
  shapeId: string,
): SlideDeck {
  const source = deck.slides[fromIndex]?.shapes.find((s) => s.id === shapeId);
  const targetSlide = deck.slides[toIndex];
  if (!source || !targetSlide) return deck;
  const target =
    targetSlide.shapes.find((s) => s.id === shapeId) ??
    targetSlide.shapes[deck.slides[fromIndex]?.shapes.indexOf(source) ?? 0];
  if (!target) return deck;
  const copied = effectiveAnimations(source).map((a, i) => ({
    ...a,
    id: `${target.id}-copy-${i}`,
  }));
  return {
    ...deck,
    slides: deck.slides.map((sl, i) =>
      i === toIndex ? mapShape(sl, target.id, (s) => withAnimations(s, copied)) : sl,
    ),
  };
}
