import type { BrowserTabState } from './browser-tab-state';
import { loadLocalBrowserSession } from './load-local-browser-session';
import { saveLocalBrowserSession } from './save-local-browser-session';

export function forgetLocalBrowserTab(tabId: string): BrowserTabState[] {
  const tabs = loadLocalBrowserSession().filter((entry) => entry.id !== tabId);
  saveLocalBrowserSession(tabs);
  return tabs;
}
