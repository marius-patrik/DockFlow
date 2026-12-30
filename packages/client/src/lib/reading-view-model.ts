import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function readingViewModel(deck: SlideDeck, slideIndex: number) {
  const visible = deck.slides.map((s, i) => ({ s, i })).filter(({ s }) => !s.hidden);
  const pos = Math.max(
    0,
    visible.findIndex(({ i }) => i >= slideIndex),
  );
  return {
    windowed: true,
    exitKey: 'Escape',
    current: visible[pos]?.i ?? 0,
    previous: visible[pos - 1]?.i ?? null,
    next: visible[pos + 1]?.i ?? null,
    total: visible.length,
  };
}
