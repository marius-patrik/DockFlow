import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { SWITCHER_FAVOURITES_KEY } from './load-switcher-favourites';

export function saveSwitcherFavourites(favourites: readonly string[]): void {
  try {
    writeScopedMirror(SWITCHER_FAVOURITES_KEY, JSON.stringify(favourites));
  } catch {
    // Storage unavailable (private mode): favourites are best-effort.
  }
}
