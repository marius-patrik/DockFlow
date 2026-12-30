import type { BrowserTabState } from '@dockflow/plugin-browser/functions/browser-engine/browser-tab-state';
import { loadLocalBrowserSession } from '@dockflow/plugin-browser/functions/browser-engine/load-local-browser-session';
import { saveLocalBrowserSession } from '@dockflow/plugin-browser/functions/browser-engine/save-local-browser-session';

export function forgetLocalBrowserTab(tabId: string): BrowserTabState[] {
  const tabs = loadLocalBrowserSession().filter((entry) => entry.id !== tabId);
  saveLocalBrowserSession(tabs);
  return tabs;
}
