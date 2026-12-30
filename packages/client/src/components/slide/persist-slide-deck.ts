import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { SLIDE_LOCAL_KEY } from './load-local-slide-deck';

/** Mirror the deck to localStorage (Postgres save is explicit via File menu). */
export function persistSlideDeck(deck: SlideDeck): void {
  writeScopedMirror(SLIDE_LOCAL_KEY, JSON.stringify(deck));
}
