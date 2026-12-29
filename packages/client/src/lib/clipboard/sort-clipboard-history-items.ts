import { clipboardHistoryState } from './clipboard-history-state';

export function sortClipboardHistoryItems() {
  clipboardHistoryState.items.sort((a, b) =>
    a.pinned === b.pinned ? b.updatedAt.localeCompare(a.updatedAt) : a.pinned ? -1 : 1,
  );
}
