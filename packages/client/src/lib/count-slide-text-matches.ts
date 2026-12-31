import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function countSlideTextMatches(deck: SlideDeck, query: string): number {
  if (!query) return 0;
  const needle = query.toLowerCase();
  let count = 0;
  for (const slide of deck.slides) {
    for (const shape of slide.shapes) {
      const haystacks = [shape.text, ...(shape.table?.rows.flat() ?? [])];
      for (const text of haystacks) {
        count += text.toLowerCase().split(needle).length - 1;
      }
    }
    count += slide.notes.toLowerCase().split(needle).length - 1;
  }
  return count;
}
