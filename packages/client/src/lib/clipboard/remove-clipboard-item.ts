import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { clipboardHistoryState } from './clipboard-history-state';
import { emitClipboardHistoryChange } from './emit-clipboard-history-change';
import { reconcileClipboardSync } from './reconcile-clipboard-sync';
import { saveLocalClipboardHistory } from './save-local-clipboard-history';
import { syncFailedToast } from './sync-failed-toast';

export function removeClipboardItem(localId: string) {
  const index = clipboardHistoryState.items.findIndex((entry) => entry.localId === localId);
  const item = clipboardHistoryState.items[index];
  clipboardHistoryState.items = clipboardHistoryState.items.filter(
    (entry) => entry.localId !== localId,
  );
  saveLocalClipboardHistory();
  emitClipboardHistoryChange();
  if (
    item?.serverId !== null &&
    item?.serverId !== undefined &&
    clipboardHistoryState.syncHandler
  ) {
    fireAndForget(
      'remove clipboard item sync',
      reconcileClipboardSync(
        clipboardHistoryState.syncHandler.remove(item.serverId),
        () => {
          if (clipboardHistoryState.items.some((entry) => entry.localId === localId)) return false;
          clipboardHistoryState.items.splice(
            Math.min(index, clipboardHistoryState.items.length),
            0,
            item,
          );
          saveLocalClipboardHistory();
          emitClipboardHistoryChange();
          return true;
        },
        () => syncFailedToast('delete that clipboard item'),
      ),
    );
  }
}
