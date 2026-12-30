import type { BrowserTabState } from '@dockflow/plugin-browser/functions/browser-engine/browser-tab-state';
import { loadLocalBrowserSession } from '@dockflow/plugin-browser/functions/browser-engine/load-local-browser-session';
import { saveLocalBrowserSession } from '@dockflow/plugin-browser/functions/browser-engine/save-local-browser-session';

export function recordLocalBrowserTab(tab: BrowserTabState): BrowserTabState[] {
  const tabs = loadLocalBrowserSession().filter((entry) => entry.id !== tab.id);
  if (!tab.private && tab.url && tab.url !== 'about:newtab') tabs.push(tab);
  saveLocalBrowserSession(tabs);
  return tabs;
}
