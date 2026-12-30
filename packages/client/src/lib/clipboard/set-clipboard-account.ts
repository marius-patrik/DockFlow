import { clipboardHistoryState } from './clipboard-history-state';
import { emitClipboardHistoryChange } from './emit-clipboard-history-change';
import { loadLocalClipboardHistory } from './load-local-clipboard-history';

/**
 * Swap the in-memory history to another account's mirror. The previous
 * account's items stay in their own localStorage key and are invisible
 * to the next account (.agents/notes/requirements/async-ownership.md).
 */
export function setClipboardAccount(userId: string | null): void {
  if (clipboardHistoryState.accountId === userId) return;
  clipboardHistoryState.accountId = userId;
  clipboardHistoryState.items = loadLocalClipboardHistory(userId);
  emitClipboardHistoryChange();
}
