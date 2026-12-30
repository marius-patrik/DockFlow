import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import type { BrowserTabState } from '@dockflow/plugin-browser/functions/browser-engine/browser-tab-state';
import { SESSION_STORAGE_KEY } from '@dockflow/plugin-browser/functions/browser-engine/storage-keys';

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
