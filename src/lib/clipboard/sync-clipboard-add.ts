import { currentAccountEpoch, isCurrentAccount } from '@/lib/account-epoch';
import { clipboardHistorySize } from './clipboard-history-size';
import { clipboardHistoryState } from './clipboard-history-state';
import type { ClipboardHistoryItem } from './clipboard-types';
import { emitClipboardHistoryChange } from './emit-clipboard-history-change';
import { persistEnabled } from './persist-enabled';
import { saveLocalClipboardHistory } from './save-local-clipboard-history';

export function syncClipboardAdd(item: ClipboardHistoryItem) {
  if (!clipboardHistoryState.syncHandler || !persistEnabled()) return;
  const epoch = currentAccountEpoch();
  clipboardHistoryState.syncHandler
    .add(item)
    .then((serverId) => {
      if (!isCurrentAccount(epoch)) return;
      if (!clipboardHistoryState.items.includes(item)) return;
      if (serverId !== null && item.serverId !== serverId) {
        item.serverId = serverId;
        saveLocalClipboardHistory();
        emitClipboardHistoryChange();
      }
    })
    .catch(() => undefined);
  clipboardHistoryState.syncHandler.prune(clipboardHistorySize()).catch(() => undefined);
}

// --- recording ----------------------------------------------------------------
