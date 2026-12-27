import { clipboardHistoryState } from './clipboard-history-state';
import { emitClipboardHistoryChange } from './emit-clipboard-history-change';
import { saveLocalClipboardHistory } from './save-local-clipboard-history';

export function clearClipboardHistory(keepPinned = true) {
  clipboardHistoryState.items = keepPinned
    ? clipboardHistoryState.items.filter((item) => item.pinned)
    : [];
  saveLocalClipboardHistory();
  emitClipboardHistoryChange();
  clipboardHistoryState.syncHandler?.clear(keepPinned).catch(() => undefined);
}
