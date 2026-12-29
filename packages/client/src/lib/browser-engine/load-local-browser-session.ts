import type { BrowserTabState } from './browser-tab-state';
import { SESSION_STORAGE_KEY } from './storage-keys';

export function loadLocalBrowserSession(): BrowserTabState[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) ?? '[]') as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (tab): tab is BrowserTabState =>
        Boolean(tab) &&
        typeof tab === 'object' &&
        typeof (tab as BrowserTabState).id === 'string' &&
        typeof (tab as BrowserTabState).url === 'string' &&
        !(tab as BrowserTabState).private,
    );
  } catch {
    return [];
  }
}
