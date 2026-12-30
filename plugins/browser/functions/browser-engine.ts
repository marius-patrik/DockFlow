/**
 * Browser engine bootstrap: service-worker registration, config/cookie
 * sync with the SW, keepalive, and opening browser tabs in Dockview.
 * One function per file in `./browser-engine/`; this path is the
 * migration barrel re-exporting the same public API.
 */

export { DEFAULT_BROWSER_CONFIG } from '@dockflow/plugin-browser/functions/browser-engine/browser-engine-config';
export { BrowserEngineError } from '@dockflow/plugin-browser/functions/browser-engine/browser-engine-error';
export { browserFrameName } from '@dockflow/plugin-browser/functions/browser-engine/browser-frame-name';
export { browserPanelId } from '@dockflow/plugin-browser/functions/browser-engine/browser-panel-id';
export type { BrowserTabState } from '@dockflow/plugin-browser/functions/browser-engine/browser-tab-state';
export { clearBrowserSiteData } from '@dockflow/plugin-browser/functions/browser-engine/clear-browser-site-data';
export { ensureBrowserEngine } from '@dockflow/plugin-browser/functions/browser-engine/ensure-browser-engine';
export { forgetLocalBrowserTab } from '@dockflow/plugin-browser/functions/browser-engine/forget-local-browser-tab';
export { frameUrlFor } from '@dockflow/plugin-browser/functions/browser-engine/frame-url-for';
export { loadLocalBrowserSession } from '@dockflow/plugin-browser/functions/browser-engine/load-local-browser-session';
export { newBrowserTabId } from '@dockflow/plugin-browser/functions/browser-engine/new-browser-tab-id';
export { openBrowserTab } from '@dockflow/plugin-browser/functions/browser-engine/open-browser-tab';
export { recordLocalBrowserTab } from '@dockflow/plugin-browser/functions/browser-engine/record-local-browser-tab';
export { saveLocalBrowserSession } from '@dockflow/plugin-browser/functions/browser-engine/save-local-browser-session';
