import { accountMirrorKey } from '@/lib/account-epoch';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { LOCAL_KEY } from './clipboard-limits';
import type { ClipboardHistoryItem } from './clipboard-types';

/**
 * Load one account's clipboard mirror
 * (`dockflow-clipboard-history:<userId|anonymous>`). The legacy unkeyed
 * copy migrates once: the first signed-in account claims it
 * (.agents/notes/requirements/async-ownership.md).
 */
export function loadLocalClipboardHistory(userId: string | null = null): ClipboardHistoryItem[] {
  try {
    const key = accountMirrorKey(LOCAL_KEY, userId);
    let raw = localStorage.getItem(key);
    if (!raw && userId) {
      const legacy = localStorage.getItem(LOCAL_KEY);
      if (legacy) {
        localStorage.setItem(key, legacy);
        localStorage.removeItem(LOCAL_KEY);
        raw = legacy;
      }
    }
    if (!raw && !userId) raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ClipboardHistoryItem[];
    return Array.isArray(parsed) ? parsed.filter((item) => item?.hash) : [];
  } catch (error) {
    reportCaughtError('load local clipboard history', error);
    return [];
  }
}
