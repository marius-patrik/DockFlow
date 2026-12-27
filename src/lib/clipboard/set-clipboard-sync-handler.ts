import { clipboardHistoryState } from './clipboard-history-state';
import type { ClipboardSyncHandler } from './clipboard-types';

export function setClipboardSyncHandler(handler: ClipboardSyncHandler | null) {
  clipboardHistoryState.syncHandler = handler;
}
