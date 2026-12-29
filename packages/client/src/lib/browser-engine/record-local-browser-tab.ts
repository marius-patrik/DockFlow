import type { BrowserTabState } from './browser-tab-state';
import { loadLocalBrowserSession } from './load-local-browser-session';
import { saveLocalBrowserSession } from './save-local-browser-session';

export function recordLocalBrowserTab(tab: BrowserTabState): BrowserTabState[] {
  const tabs = loadLocalBrowserSession().filter((entry) => entry.id !== tab.id);
  if (!tab.private && tab.url && tab.url !== 'about:newtab') tabs.push(tab);
  saveLocalBrowserSession(tabs);
  return tabs;
}
