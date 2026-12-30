import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { parseLayoutHistory } from '@/lib/layout-history/parse-layout-history';
import { LAYOUT_HISTORY_KEY } from '@/lib/layout-history/record-layout-snapshot';
import { stepLayoutHistory } from '@/lib/layout-history/step-layout-history';
import { loadLayout } from './load-layout';
import { saveLayout } from './save-layout';

/**
 * Step through recorded arrangements (§12 time machine). Returns the
 * position reached ("2 of 5"), or null at either end / with no
 * history, so the caller explains instead of silently no-oping.
 */
export function stepLayoutArrangement(direction: -1 | 1): string | null {
  let history = parseLayoutHistory(null);
  try {
    history = parseLayoutHistory(readScopedMirror(LAYOUT_HISTORY_KEY));
  } catch (error) {
    ignoreCaughtError(
      'read layout history',
      error,
      'unreadable history reads as nothing to step through',
    );
    return null;
  }
  const stepped = stepLayoutHistory(history, direction);
  if (stepped.entry === null) return null;
  let blob: unknown;
  try {
    blob = JSON.parse(stepped.entry);
  } catch (error) {
    ignoreCaughtError(
      'parse layout history entry',
      error,
      'a corrupt history entry reads as nothing to step to',
    );
    return null;
  }
  if (!loadLayout(blob)) return null;
  try {
    writeScopedMirror(LAYOUT_HISTORY_KEY, JSON.stringify(stepped.history));
  } catch {
    // Stepped arrangement is on screen; persistence is best-effort.
  }
  // Persist the stepped arrangement as current without recording it
  // as a new step (that would truncate the forward branch).
  saveLayout({ recordHistory: false });
  return `${stepped.history.index + 1} of ${stepped.history.entries.length}`;
}
