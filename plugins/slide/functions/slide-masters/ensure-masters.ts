import type { SlideDeck } from '../slide-model';
import { makeMaster } from './make-master';

/** Deck with masters materialised (legacy decks get a default master). */
export function ensureMasters(deck: SlideDeck): SlideDeck {
  if (deck.masters.length) {
    const active = deck.masters.some((m) => m.id === deck.activeMasterId)
      ? deck.activeMasterId
      : (deck!.masters[0]?.id ?? '');
    return { ...deck, activeMasterId: active };
  }
  const master = makeMaster(deck.theme, `${deck.theme.name} master`);
  return { ...deck, masters: [master], activeMasterId: master.id };
}
