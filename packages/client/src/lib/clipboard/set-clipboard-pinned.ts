import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { clipboardHistoryState } from './clipboard-history-state';
import { emitClipboardHistoryChange } from './emit-clipboard-history-change';
import { reconcileClipboardSync } from './reconcile-clipboard-sync';
import { saveLocalClipboardHistory } from './save-local-clipboard-history';
import { sortClipboardHistoryItems } from './sort-clipboard-history-items';
import { syncFailedToast } from './sync-failed-toast';

export function setClipboardPinned(localId: string, pinned: boolean) {
  const item = clipboardHistoryState.items.find((entry) => entry.localId === localId);
  if (!item) return;
  const previous = item.pinned;
  item.pinned = pinned;
  sortClipboardHistoryItems();
  saveLocalClipboardHistory();
  emitClipboardHistoryChange();
  if (item.serverId !== null && clipboardHistoryState.syncHandler) {
    fireAndForget(
      'pin clipboard item sync',
      reconcileClipboardSync(
        clipboardHistoryState.syncHandler.setPinned(item.serverId, pinned),
        () => {
          if (!clipboardHistoryState.items.includes(item) || item.pinned !== pinned) return false;
          item.pinned = previous;
          sortClipboardHistoryItems();
          saveLocalClipboardHistory();
          emitClipboardHistoryChange();
          return true;
        },
        () => syncFailedToast(pinned ? 'pin that clipboard item' : 'unpin that clipboard item'),
      ),
    );
  }
}
