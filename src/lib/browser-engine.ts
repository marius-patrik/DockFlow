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
let activeWorker: ServiceWorker | null = null;

/**
 * Registration/bootstrap failure with the detail the browser's generic
 * "ServiceWorker script evaluation failed" hides: which script, which
 * scope, and the underlying error name/message (or, when the SW itself
 * caught an importScripts failure, that script + cause). The panel
 * renders `message` verbatim.
 */
export class BrowserEngineError extends Error {
  readonly scriptUrl: string;
  readonly scope: string;
  readonly causeName: string;

  constructor(detail: { scriptUrl: string; scope: string; causeName: string; cause: string }) {
    super(
      `Browser engine service worker failed — script ${detail.scriptUrl}, ` +
        `scope ${detail.scope}: ${detail.causeName}: ${detail.cause}`,
    );
    this.name = 'BrowserEngineError';
    this.scriptUrl = detail.scriptUrl;
    this.scope = detail.scope;
    this.causeName = detail.causeName;
  }
}

function engineError(causeName: string, cause: string): BrowserEngineError {
  return new BrowserEngineError({
    scriptUrl: new URL(BROWSER_SW_PATH, window.location.origin).href,
    scope: new URL(BROWSER_SW_SCOPE, window.location.origin).href,
    causeName,
    cause,
  });
}

function postToServiceWorker(message: unknown) {
  // The panel page ('/') is outside the SW scope ('/scramjet/'), so
  // navigator.serviceWorker.controller is null there; message the
  // registration's active worker directly.
  const worker = activeWorker ?? navigator.serviceWorker?.controller;
  worker?.postMessage(message);
}

interface ServiceWorkerStatus {
  ok: boolean;
  loadError: { script: string; name: string; message: string } | null;
}

/** Resolve once the registration has an active worker (or give up). */
function waitForActiveWorker(registration: ServiceWorkerRegistration): Promise<void> {
  if (registration.active) return Promise.resolve();
  const worker = registration.installing ?? registration.waiting;
  if (!worker) return Promise.resolve();
  return new Promise((resolve) => {
    const timeout = setTimeout(resolve, 10000);
    worker.addEventListener('statechange', () => {
      if (worker.state === 'activated' || worker.state === 'redundant') {
        clearTimeout(timeout);
        resolve();
      }
    });
  });
}

/** Ask the SW whether its importScripts evaluation succeeded. */
function probeServiceWorkerStatus(
  registration: ServiceWorkerRegistration,
): Promise<ServiceWorkerStatus | null> {
  const worker = registration.active ?? registration.waiting ?? registration.installing;
  if (!worker) return Promise.resolve(null);
  activeWorker = worker;
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timeout = setTimeout(() => resolve(null), 3000);
    channel.port1.onmessage = (event: MessageEvent<ServiceWorkerStatus>) => {
      clearTimeout(timeout);
      resolve(event.data);
    };
    worker.postMessage({ type: 'dockflow-browser:status-request' }, [channel.port2]);
  });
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
    const data = event.data as {
      type?: string | undefined;
      profile?: string;
      dump?: string;
    } | null;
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
    return Promise.reject(
      engineError(
        'NotSupportedError',
        `service workers unavailable (origin ${window.location.origin}, ` +
          `secure context: ${window.isSecureContext})`,
      ),
    );
  }
  installCookiePersistence();
  if (!registrationPromise) {
    registrationPromise = (async () => {
      let registration: ServiceWorkerRegistration;
      try {
        registration = await navigator.serviceWorker.register(BROWSER_SW_PATH, {
          scope: BROWSER_SW_SCOPE,
          updateViaCache: 'none',
          type: 'classic',
        });
      } catch (error) {
        throw engineError(
          error instanceof Error ? error.name : 'Error',
          error instanceof Error ? error.message : String(error),
        );
      }
      // NOT navigator.serviceWorker.ready: that only settles for a
      // registration matching the current page URL, and the panel page
      // ('/') is outside this SW's scope ('/scramjet/'), so it would
      // hang forever. Wait for this registration's worker to activate.
      await waitForActiveWorker(registration);
      const status = await probeServiceWorkerStatus(registration);
      if (status && !status.ok && status.loadError) {
        throw engineError(
          status.loadError.name,
          `importScripts(${status.loadError.script}) failed: ${status.loadError.message}`,
        );
      }
      // No controllerchange wait: the panel page is outside the SW
      // scope, so it is never controlled; activeWorker messaging above
      // is the channel. Refresh it in case activation swapped workers.
      activeWorker = registration.active ?? activeWorker;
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
          postToServiceWorker('keepalive');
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
    activeWorker = null;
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
  private?: boolean | undefined;
  title?: string;
  id?: string | undefined;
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
