import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import type { SlideDeck } from '../../functions/slide-model';
import { SLIDE_LOCAL_KEY } from './load-local-slide-deck';

/** Mirror the deck to localStorage (Postgres save is explicit via File menu). */
export function persistSlideDeck(deck: SlideDeck): void {
  writeScopedMirror(SLIDE_LOCAL_KEY, JSON.stringify(deck));
}
