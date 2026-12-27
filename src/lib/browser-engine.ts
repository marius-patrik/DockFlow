/**
 * Browser engine bootstrap: service-worker registration, config/cookie
 * sync with the SW, keepalive, and opening browser tabs in Dockview.
 * One function per file in `./browser-engine/`; this path is the
 * migration barrel re-exporting the same public API.
 */

export {
  type BrowserEngineConfig,
  DEFAULT_BROWSER_CONFIG,
} from './browser-engine/browser-engine-config';
export { BrowserEngineError } from './browser-engine/browser-engine-error';
export { browserPanelId } from './browser-engine/browser-panel-id';
export type { BrowserTabState } from './browser-engine/browser-tab-state';
export { clearBrowserSiteData } from './browser-engine/clear-browser-site-data';
export { ensureBrowserEngine } from './browser-engine/ensure-browser-engine';
export { forgetLocalBrowserTab } from './browser-engine/forget-local-browser-tab';
export { frameUrlFor } from './browser-engine/frame-url-for';
export { loadLocalBrowserSession } from './browser-engine/load-local-browser-session';
export { newBrowserTabId } from './browser-engine/new-browser-tab-id';
export { openBrowserTab } from './browser-engine/open-browser-tab';
export type { OpenBrowserTabOptions } from './browser-engine/open-browser-tab-options';
export { recordLocalBrowserTab } from './browser-engine/record-local-browser-tab';
export { saveLocalBrowserSession } from './browser-engine/save-local-browser-session';
export { sendBrowserConfig } from './browser-engine/send-browser-config';
