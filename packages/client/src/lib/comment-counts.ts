import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function commentCounts(deck: SlideDeck): { open: number; resolved: number; total: number } {
  let open = 0;
  let resolved = 0;
  for (const slide of deck.slides) for (const c of slide.comments) c.resolved ? resolved++ : open++;
  return { open, resolved, total: open + resolved };
}
