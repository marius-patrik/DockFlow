import { clipboardHistoryState } from './clipboard-history-state';
import { emitClipboardHistoryChange } from './emit-clipboard-history-change';
import { saveLocalClipboardHistory } from './save-local-clipboard-history';

export function removeClipboardItem(localId: string) {
  const item = clipboardHistoryState.items.find((entry) => entry.localId === localId);
  clipboardHistoryState.items = clipboardHistoryState.items.filter(
    (entry) => entry.localId !== localId,
  );
  saveLocalClipboardHistory();
  emitClipboardHistoryChange();
  if (item?.serverId !== null && item?.serverId !== undefined) {
    clipboardHistoryState.syncHandler?.remove(item.serverId).catch(() => undefined);
  }
}
