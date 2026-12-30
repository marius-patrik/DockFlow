import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import type { BrowserTabState } from './browser-tab-state';
import { SESSION_STORAGE_KEY } from './storage-keys';

export function saveLocalBrowserSession(tabs: BrowserTabState[]): void {
  try {
    writeScopedMirror(
      SESSION_STORAGE_KEY,
      JSON.stringify(tabs.filter((tab) => !tab.private && tab.url && tab.url !== 'about:newtab')),
    );
  } catch {
    // ignore storage failures
  }
}
