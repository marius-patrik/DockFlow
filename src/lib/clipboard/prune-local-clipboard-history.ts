import { clipboardHistorySize } from './clipboard-history-size';
import { clipboardHistoryState } from './clipboard-history-state';

export function pruneLocalClipboardHistory() {
  const limit = clipboardHistorySize();
  let unpinned = 0;
  clipboardHistoryState.items = clipboardHistoryState.items.filter((item) => {
    if (item.pinned) return true;
    unpinned += 1;
    return unpinned <= limit;
  });
}
