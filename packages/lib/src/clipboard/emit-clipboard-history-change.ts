import { clipboardHistoryState } from './clipboard-history-state';

export function emitClipboardHistoryChange() {
  clipboardHistoryState.version += 1;
  for (const listener of clipboardHistoryState.listeners) listener();
}
