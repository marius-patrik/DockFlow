import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { clipboardHistoryState } from './clipboard-history-state';
import { emitClipboardHistoryChange } from './emit-clipboard-history-change';
import { reconcileClipboardSync } from './reconcile-clipboard-sync';
import { saveLocalClipboardHistory } from './save-local-clipboard-history';
import { syncFailedToast } from './sync-failed-toast';

export function clearClipboardHistory(keepPinned = true) {
  const removed = clipboardHistoryState.items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => !keepPinned || !item.pinned);
  clipboardHistoryState.items = keepPinned
    ? clipboardHistoryState.items.filter((item) => item.pinned)
    : [];
  saveLocalClipboardHistory();
  emitClipboardHistoryChange();
  if (clipboardHistoryState.syncHandler) {
    fireAndForget(
      'clear clipboard history sync',
      reconcileClipboardSync(
        clipboardHistoryState.syncHandler.clear(keepPinned),
        () => {
          const present = new Set(clipboardHistoryState.items.map((item) => item.localId));
          const restore = removed.filter(({ item }) => !present.has(item.localId));
          if (restore.length === 0) return false;
          for (const { item, index } of restore) {
            clipboardHistoryState.items.splice(
              Math.min(index, clipboardHistoryState.items.length),
              0,
              item,
            );
          }
          saveLocalClipboardHistory();
          emitClipboardHistoryChange();
          return true;
        },
        () => syncFailedToast('clear clipboard history'),
      ),
    );
  }
}
