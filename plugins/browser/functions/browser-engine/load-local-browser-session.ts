import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { BrowserTabState } from '@dockflow/plugin-browser/functions/browser-engine/browser-tab-state';
import { SESSION_STORAGE_KEY } from '@dockflow/plugin-browser/functions/browser-engine/storage-keys';

export function loadLocalBrowserSession(): BrowserTabState[] {
  try {
    const parsed = JSON.parse(readScopedMirror(SESSION_STORAGE_KEY) ?? '[]') as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (tab): tab is BrowserTabState =>
        Boolean(tab) &&
        typeof tab === 'object' &&
        typeof (tab as BrowserTabState).id === 'string' &&
        typeof (tab as BrowserTabState).url === 'string' &&
        !(tab as BrowserTabState).private,
    );
  } catch (error) {
    ignoreCaughtError(
      'parse local browser session',
      error,
      'junk or private-mode storage reads as no restorable tabs',
    );
    return [];
  }
}
