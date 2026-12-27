import { BROWSER_BLOCKED_DOMAINS, BROWSER_BLOCKED_HOSTNAMES } from './browser-blocklist';
import { BROWSER_SW_PATH, BROWSER_SW_SCOPE, type BrowserProfile, proxiedUrl } from './browser-url';

/**
 * Browser engine bootstrap: service-worker registration, config/cookie
 * sync with the SW, keepalive, and opening browser tabs in Dockview.
 *
 * Dockview integration (documented in /tmp/browser-integration.md):
 * panel id 'browser' (singleton new-tab) and per-page panels
 * 'browser:<id>' with component 'browser-page' and params
 * {browserId, url, private}. openBrowserTab uses the live Dockview API
 * when available and otherwise dispatches 'dockflow:open-browser' for
 * the shell to handle.
 */

export interface BrowserEngineConfig {
  adBlock: boolean;
  allowLocalNetwork: boolean;
  pdfHandoff: boolean;
}

export const DEFAULT_BROWSER_CONFIG: BrowserEngineConfig = {
  adBlock: true,
  allowLocalNetwork: false,
  pdfHandoff: true,
};

const COOKIE_STORAGE_KEY = 'dockflow-browser-cookies';
const SESSION_STORAGE_KEY = 'dockflow-browser-session';

let registrationPromise: Promise<ServiceWorkerRegistration> | null = null;
let keepaliveTimer: ReturnType<typeof setInterval> | null = null;
let cookieListenerInstalled = false;
let currentConfig: BrowserEngineConfig = { ...DEFAULT_BROWSER_CONFIG };

function postToServiceWorker(message: unknown) {
  navigator.serviceWorker?.controller?.postMessage(message);
}

export function sendBrowserConfig(config: BrowserEngineConfig) {
  currentConfig = { ...config };
  postToServiceWorker({
    type: 'dockflow-browser:config',
    ...currentConfig,
    blockedDomains: [...BROWSER_BLOCKED_DOMAINS, ...BROWSER_BLOCKED_HOSTNAMES],
  });
}

function installCookiePersistence() {
  if (cookieListenerInstalled || !('serviceWorker' in navigator)) return;
  cookieListenerInstalled = true;
  navigator.serviceWorker.addEventListener('message', (event) => {
    const data = event.data as { type?: string; profile?: string; dump?: string } | null;
    if (data?.type === 'dockflow-browser:cookies' && data.profile === 'normal') {
      try {
        if (data.dump) localStorage.setItem(COOKIE_STORAGE_KEY, data.dump);
        else localStorage.removeItem(COOKIE_STORAGE_KEY);
      } catch {
        // Storage full/blocked: cookies live in the SW until it restarts.
      }
    }
  });
}

/** Register the SW (once), push config + persisted cookies, start keepalive. */
export function ensureBrowserEngine(
  config: BrowserEngineConfig = currentConfig,
): Promise<ServiceWorkerRegistration> {
  if (!('serviceWorker' in navigator)) {
    return Promise.reject(new Error('Service workers are not available in this browser'));
  }
  installCookiePersistence();
  if (!registrationPromise) {
    registrationPromise = (async () => {
      const registration = await navigator.serviceWorker.register(BROWSER_SW_PATH, {
        scope: BROWSER_SW_SCOPE,
        updateViaCache: 'none',
      });
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise<void>((resolve) => {
          const timeout = setTimeout(resolve, 3000);
          navigator.serviceWorker.addEventListener(
            'controllerchange',
            () => {
              clearTimeout(timeout);
              resolve();
            },
            { once: true },
          );
        });
      }
      sendBrowserConfig(config);
      const dump = localStorage.getItem(COOKIE_STORAGE_KEY);
      if (dump) {
        postToServiceWorker({ type: 'dockflow-browser:load-cookies', profile: 'normal', dump });
      }
      if (!keepaliveTimer) {
        // Idle SWs are killed after ~30s and lose routing state; pinging
        // with a string (ignored by the handler) keeps it warm, and
        // re-sending config heals a SW that restarted anyway.
        keepaliveTimer = setInterval(() => {
          navigator.serviceWorker.controller?.postMessage('keepalive');
          sendBrowserConfig(currentConfig);
        }, 15000);
      }
      return registration;
    })();
    registrationPromise.catch(() => {
      registrationPromise = null;
    });
  } else {
    sendBrowserConfig(config);
  }
  return registrationPromise;
}

export async function clearBrowserSiteData(options: {
  cookies: boolean;
  cache: boolean;
  serviceWorker: boolean;
}): Promise<void> {
  if (options.cookies) {
    postToServiceWorker({ type: 'dockflow-browser:clear-cookies', profile: 'normal' });
    postToServiceWorker({ type: 'dockflow-browser:clear-cookies', profile: 'private' });
    localStorage.removeItem(COOKIE_STORAGE_KEY);
  }
  if (options.cache && 'caches' in window) {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
  }
  if (options.serviceWorker && 'serviceWorker' in navigator) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      registrations
        .filter((registration) => registration.scope.includes(BROWSER_SW_SCOPE))
        .map((registration) => registration.unregister()),
    );
    registrationPromise = null;
  }
}

// --- tabs / session ------------------------------------------------------------

export interface BrowserTabState {
  id: string;
  url: string;
  title: string;
  private: boolean;
  updatedAt: number;
}

export function newBrowserTabId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function browserPanelId(tabId: string): string {
  return `browser:${tabId}`;
}

export function loadLocalBrowserSession(): BrowserTabState[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) ?? '[]') as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (tab): tab is BrowserTabState =>
        Boolean(tab) &&
        typeof tab === 'object' &&
        typeof (tab as BrowserTabState).id === 'string' &&
        typeof (tab as BrowserTabState).url === 'string' &&
        !(tab as BrowserTabState).private,
    );
  } catch {
    return [];
  }
}

export function saveLocalBrowserSession(tabs: BrowserTabState[]): void {
  try {
    localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify(tabs.filter((tab) => !tab.private && tab.url && tab.url !== 'about:newtab')),
    );
  } catch {
    // ignore storage failures
  }
}

/** Merge one tab into the local session record (private tabs excluded). */
export function recordLocalBrowserTab(tab: BrowserTabState): BrowserTabState[] {
  const tabs = loadLocalBrowserSession().filter((entry) => entry.id !== tab.id);
  if (!tab.private && tab.url && tab.url !== 'about:newtab') tabs.push(tab);
  saveLocalBrowserSession(tabs);
  return tabs;
}

export function forgetLocalBrowserTab(tabId: string): BrowserTabState[] {
  const tabs = loadLocalBrowserSession().filter((entry) => entry.id !== tabId);
  saveLocalBrowserSession(tabs);
  return tabs;
}

interface DockviewLike {
  getPanel: (
    id: string,
  ) => { api: { setActive: () => void; setTitle: (t: string) => void } } | undefined;
  addPanel: (options: Record<string, unknown>) => unknown;
  activePanel?: unknown;
  panels: { id: string }[];
}

function dockviewApi(): DockviewLike | null {
  const api = (globalThis as { __dockflowApi?: DockviewLike }).__dockflowApi;
  return api ?? null;
}

export interface OpenBrowserTabOptions {
  url?: string;
  private?: boolean;
  title?: string;
  id?: string;
}

/**
 * Open a browser page as its own Dockview tab (browser:<id>). Falls back
 * to a 'dockflow:open-browser' CustomEvent when Dockview is not up yet
 * (shell integration listens for it; see integration notes).
 */
export function openBrowserTab(options: OpenBrowserTabOptions = {}): string {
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

export function frameUrlFor(url: string, profile: BrowserProfile): string {
  return proxiedUrl(url, profile, window.location.origin);
}
