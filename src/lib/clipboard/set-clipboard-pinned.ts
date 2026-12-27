import { clipboardHistoryState } from './clipboard-history-state';
import { emitClipboardHistoryChange } from './emit-clipboard-history-change';
import { saveLocalClipboardHistory } from './save-local-clipboard-history';
import { sortClipboardHistoryItems } from './sort-clipboard-history-items';

export function setClipboardPinned(localId: string, pinned: boolean) {
  const item = clipboardHistoryState.items.find((entry) => entry.localId === localId);
  if (!item) return;
  item.pinned = pinned;
  sortClipboardHistoryItems();
  saveLocalClipboardHistory();
  emitClipboardHistoryChange();
  if (item.serverId !== null) {
    clipboardHistoryState.syncHandler?.setPinned(item.serverId, pinned).catch(() => undefined);
  }
}
