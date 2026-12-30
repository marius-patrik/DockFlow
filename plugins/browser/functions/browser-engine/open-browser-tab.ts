import { recordRecentEntity } from '@dockflow/lib/switcher/record-recent-entity';
import { browserPanelId } from '@dockflow/plugin-browser/functions/browser-engine/browser-panel-id';
import { dockviewApi } from '@dockflow/plugin-browser/functions/browser-engine/dockview-api';
import { newBrowserTabId } from '@dockflow/plugin-browser/functions/browser-engine/new-browser-tab-id';
import type { OpenBrowserTabOptions } from '@dockflow/plugin-browser/functions/browser-engine/open-browser-tab-options';

/**
 * Open a browser page as its own Dockview tab (browser:<id>). Falls back
 * to a 'dockflow:open-browser' CustomEvent when Dockview is not up yet
 * (shell integration listens for it; see integration notes).
 */
export function openBrowserTab(options: OpenBrowserTabOptions = {}): string {
  // Closed-site recents for the MRU switcher (UX §2): real pages only,
  // never private tabs or the new-tab page.
  if (options.url && options.url !== 'about:newtab' && !options.private) {
    recordRecentEntity({
      kind: 'site',
      id: options.url,
      label: options.title?.trim() || options.url,
      detail: options.url,
    });
  }
  const id = options.id ?? newBrowserTabId();
  const panelId = browserPanelId(id);
  const api = dockviewApi();
  if (api) {
    const existing = api.getPanel(panelId);
    if (existing) {
      existing.api.setActive();
      return id;
    }
    try {
      api.addPanel({
        id: panelId,
        component: 'browser-page',
        title: options.title || 'Browser',
        params: {
          browserId: id,
          url: options.url ?? 'about:newtab',
          private: Boolean(options.private),
        },
        ...(api.activePanel
          ? { position: { referencePanel: api.activePanel, direction: 'within' } }
          : {}),
      });
      return id;
    } catch {
      // Component not registered yet (integration pending): fall through.
    }
  }
  window.dispatchEvent(
    new CustomEvent('dockflow:open-browser', {
      detail: {
        id,
        url: options.url ?? 'about:newtab',
        private: Boolean(options.private),
        title: options.title,
      },
    }),
  );
  return id;
}
