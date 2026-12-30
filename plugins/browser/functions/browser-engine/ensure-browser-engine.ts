import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { BROWSER_SW_PATH, BROWSER_SW_SCOPE } from '@dockflow/plugin-browser/functions/browser-url';
import type { BrowserEngineConfig } from '@dockflow/plugin-browser/functions/browser-engine/browser-engine-config';
import { browserEngineState } from '@dockflow/plugin-browser/functions/browser-engine/browser-engine-state';
import { installCookiePersistence } from '@dockflow/plugin-browser/functions/browser-engine/install-cookie-persistence';
import { makeBrowserEngineError } from '@dockflow/plugin-browser/functions/browser-engine/make-browser-engine-error';
import { postToServiceWorker } from '@dockflow/plugin-browser/functions/browser-engine/post-to-service-worker';
import { probeServiceWorkerStatus } from '@dockflow/plugin-browser/functions/browser-engine/probe-service-worker-status';
import { sendBrowserConfig } from '@dockflow/plugin-browser/functions/browser-engine/send-browser-config';
import { COOKIE_STORAGE_KEY } from '@dockflow/plugin-browser/functions/browser-engine/storage-keys';
import { waitForActiveWorker } from '@dockflow/plugin-browser/functions/browser-engine/wait-for-active-worker';

/** Register the SW (once), push config + persisted cookies, start keepalive. */
export function ensureBrowserEngine(
  config: BrowserEngineConfig = browserEngineState.currentConfig,
): Promise<ServiceWorkerRegistration> {
  if (!('serviceWorker' in navigator)) {
    return Promise.reject(
      makeBrowserEngineError(
        'NotSupportedError',
        `service workers unavailable (origin ${window.location.origin}, ` +
          `secure context: ${window.isSecureContext})`,
      ),
    );
  }
  installCookiePersistence();
  if (!browserEngineState.registrationPromise) {
    browserEngineState.registrationPromise = (async () => {
      let registration: ServiceWorkerRegistration;
      try {
        registration = await navigator.serviceWorker.register(BROWSER_SW_PATH, {
          scope: BROWSER_SW_SCOPE,
          updateViaCache: 'none',
          type: 'classic',
        });
      } catch (error) {
        throw makeBrowserEngineError(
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
        throw makeBrowserEngineError(
          status.loadError.name,
          `importScripts(${status.loadError.script}) failed: ${status.loadError.message}`,
        );
      }
      // No controllerchange wait: the panel page is outside the SW
      // scope, so it is never controlled; activeWorker messaging above
      // is the channel. Refresh it in case activation swapped workers.
      browserEngineState.activeWorker = registration.active ?? browserEngineState.activeWorker;
      sendBrowserConfig(config);
      const dump = readScopedMirror(COOKIE_STORAGE_KEY);
      if (dump) {
        postToServiceWorker({ type: 'dockflow-browser:load-cookies', profile: 'normal', dump });
      }
      if (!browserEngineState.keepaliveTimer) {
        // Idle SWs are killed after ~30s and lose routing state; pinging
        // with a string (ignored by the handler) keeps it warm, and
        // re-sending config heals a SW that restarted anyway.
        browserEngineState.keepaliveTimer = setInterval(() => {
          postToServiceWorker('keepalive');
          sendBrowserConfig(browserEngineState.currentConfig);
        }, 15000);
      }
      return registration;
    })();
    browserEngineState.registrationPromise.catch((error) => {
      ignoreCaughtError(
        'register browser engine',
        error,
        'the rejection still propagates to the caller awaiting registration; this handler only clears the cached promise',
      );
      browserEngineState.registrationPromise = null;
    });
  } else {
    sendBrowserConfig(config);
  }
  return browserEngineState.registrationPromise;
}
