import type { SlideDeck } from '../slide-model';
import { mapMaster } from './map-master';

export function deleteLayout(deck: SlideDeck, masterId: string, layoutId: string): SlideDeck {
  const next = mapMaster(deck, masterId, (master) =>
    master.layouts.length <= 1
      ? master
      : { ...master, layouts: master.layouts.filter((l) => l.id !== layoutId) },
  );
  return {
    ...next,
    slides: next.slides.map((s) =>
      s.layoutId === layoutId ? { ...s, layoutId: '', layout: 'title-content' as const } : s,
    ),
  };
}
