import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { currentAccountEpoch } from '@/lib/current-account-epoch';
import { isCurrentAccount } from '@/lib/is-current-account';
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
    .catch((error: unknown) => reportCaughtError('sync clipboard item to account', error));
  clipboardHistoryState.syncHandler
    .prune(clipboardHistorySize())
    .catch((error: unknown) => reportCaughtError('prune synced clipboard history', error));
}

// --- recording ----------------------------------------------------------------
