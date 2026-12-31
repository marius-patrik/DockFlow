import { accountMirrorKey } from '@/lib/account-mirror-key';
import { clipboardHistoryState } from './clipboard-history-state';
import { LOCAL_KEY } from './clipboard-limits';
import { persistEnabled } from './persist-enabled';

export function saveLocalClipboardHistory() {
  const key = accountMirrorKey(LOCAL_KEY, clipboardHistoryState.accountId);
  try {
    if (!persistEnabled()) {
      localStorage.removeItem(key);
      return;
    }
    localStorage.setItem(key, JSON.stringify(clipboardHistoryState.items));
    if (clipboardHistoryState.accountId) localStorage.removeItem(LOCAL_KEY);
  } catch {
    // Quota (large images): drop image payloads and retry once.
    try {
      const slim = clipboardHistoryState.items.map((item) =>
        item.kind === 'image' ? { ...item, imageDataUrl: null } : item,
      );
      localStorage.setItem(key, JSON.stringify(slim));
    } catch {
      // History stays in memory for the session.
    }
  }
}
