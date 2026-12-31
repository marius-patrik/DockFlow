import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { parseLayoutHistory } from '@/lib/layout-history/parse-layout-history';
import {
  LAYOUT_HISTORY_KEY,
  recordLayoutSnapshot,
} from '@/lib/layout-history/record-layout-snapshot';
import { useAppStore } from '@/store/app-store';
import { currentBlob } from './current-blob';
import { applying } from './set-applying';
import { syncHandler } from './set-layout-sync-handler';

/** Persist to localStorage (via the Zustand store) and sync to the account. */
export function saveLayout(options?: { recordHistory?: boolean }) {
  const blob = currentBlob();
  if (!blob) return;
  useAppStore.getState().setLayoutBlob(blob);
  syncHandler?.(blob);
  // Time-machine history (§12): every distinct arrangement is a step
  // the user can walk back through. Stepping itself suppresses this
  // via `applying`, so a restored arrangement is not re-recorded.
  if (!applying && options?.recordHistory !== false) {
    try {
      const history = recordLayoutSnapshot(
        parseLayoutHistory(readScopedMirror(LAYOUT_HISTORY_KEY)),
        JSON.stringify(blob),
      );
      writeScopedMirror(LAYOUT_HISTORY_KEY, JSON.stringify(history));
    } catch {
      // History is a convenience; a full/blocked store never breaks save.
    }
  }
}
