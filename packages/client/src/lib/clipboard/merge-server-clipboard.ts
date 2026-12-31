import { isCurrentAccount } from '@/lib/is-current-account';
import { clipboardHistoryState } from './clipboard-history-state';
import type { ClipboardHistoryItem } from './clipboard-types';
import { emitClipboardHistoryChange } from './emit-clipboard-history-change';
import { pruneLocalClipboardHistory } from './prune-local-clipboard-history';
import { saveLocalClipboardHistory } from './save-local-clipboard-history';
import { sortClipboardHistoryItems } from './sort-clipboard-history-items';

/** Merge server items into local history (server wins on hash match). */
export function mergeServerClipboard(serverItems: ClipboardHistoryItem[], epoch?: number) {
  // A list fetched for the previous account never merges into this one.
  if (epoch !== undefined && !isCurrentAccount(epoch)) return;
  const byHash = new Map(clipboardHistoryState.items.map((item) => [item.hash, item]));
  for (const serverItem of serverItems) {
    const local = byHash.get(serverItem.hash);
    if (local) {
      local.serverId = serverItem.serverId;
      local.pinned = local.pinned || serverItem.pinned;
      if (serverItem.updatedAt > local.updatedAt) local.updatedAt = serverItem.updatedAt;
      if (!local.imageDataUrl && serverItem.imageDataUrl) {
        local.imageDataUrl = serverItem.imageDataUrl;
      }
    } else {
      clipboardHistoryState.items.push(serverItem);
    }
  }
  sortClipboardHistoryItems();
  pruneLocalClipboardHistory();
  saveLocalClipboardHistory();
  emitClipboardHistoryChange();
}
