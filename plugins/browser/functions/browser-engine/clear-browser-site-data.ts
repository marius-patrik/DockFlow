import { removeScopedMirror } from '@dockflow/lib/account-mirror/remove-scoped-mirror';
import { BROWSER_SW_SCOPE } from '../browser-url';
import { browserEngineState } from './browser-engine-state';
import { postToServiceWorker } from './post-to-service-worker';
import { COOKIE_STORAGE_KEY } from './storage-keys';

export async function clearBrowserSiteData(options: {
  cookies: boolean;
  cache: boolean;
  serviceWorker: boolean;
}): Promise<void> {
  if (options.cookies) {
    postToServiceWorker({ type: 'dockflow-browser:clear-cookies', profile: 'normal' });
    postToServiceWorker({ type: 'dockflow-browser:clear-cookies', profile: 'private' });
    removeScopedMirror(COOKIE_STORAGE_KEY);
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
    browserEngineState.registrationPromise = null;
    browserEngineState.activeWorker = null;
  }
}
