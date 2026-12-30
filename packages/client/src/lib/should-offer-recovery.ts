import type { RecoverySnapshot } from '@dockflow/plugin-slide/functions/slide-file';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

/** Offer recovery only when the snapshot is newer than the last server save
 * (or the deck was never saved) and actually differs from the open deck. */
export function shouldOfferRecovery(
  snapshot: RecoverySnapshot | null,
  openDeck: SlideDeck,
  serverUpdatedAt: string | null,
): boolean {
  if (!snapshot) return false;
  if (serverUpdatedAt && snapshot.savedAt <= Date.parse(serverUpdatedAt)) return false;
  return JSON.stringify(snapshot.deck) !== JSON.stringify(openDeck);
}
