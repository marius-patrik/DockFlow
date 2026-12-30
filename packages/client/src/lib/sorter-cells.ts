import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import type { SorterCell } from '@dockflow/plugin-slide/functions/slide-view';

export function sorterCells(deck: SlideDeck): SorterCell[] {
  return deck.slides.map((slide, slideIndex) => ({
    slideIndex,
    slideId: slide.id,
    title: slide.shapes.find((sh) => sh.role === 'title')?.text.split('\n')[0] ?? '',
    hidden: slide.hidden,
    section: slide.section,
    hasTransition: slide.transition.kind !== 'none',
    animationCount: slide.shapes.reduce(
      (n, sh) => n + Math.max(sh.animations.length, sh.animation.effect === 'none' ? 0 : 1),
      0,
    ),
    timingMs: slide.transition.advanceAfterMs,
    commentCount: slide.comments.length,
  }));
}
