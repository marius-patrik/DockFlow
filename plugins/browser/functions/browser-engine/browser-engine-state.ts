import {
  type BrowserEngineConfig,
  DEFAULT_BROWSER_CONFIG,
} from '@dockflow/plugin-browser/functions/browser-engine/browser-engine-config';

/** Mutable service-worker bootstrap state, shared by the engine helpers. */
export const browserEngineState: {
  registrationPromise: Promise<ServiceWorkerRegistration> | null;
  keepaliveTimer: ReturnType<typeof setInterval> | null;
  cookieListenerInstalled: boolean;
  currentConfig: BrowserEngineConfig;
  activeWorker: ServiceWorker | null;
} = {
  registrationPromise: null,
  keepaliveTimer: null,
  cookieListenerInstalled: false,
  currentConfig: { ...DEFAULT_BROWSER_CONFIG },
  activeWorker: null,
};
