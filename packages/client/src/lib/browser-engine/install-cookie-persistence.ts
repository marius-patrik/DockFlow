import { browserEngineState } from './browser-engine-state';
import { COOKIE_STORAGE_KEY } from './storage-keys';

export function installCookiePersistence() {
  if (browserEngineState.cookieListenerInstalled || !('serviceWorker' in navigator)) return;
  browserEngineState.cookieListenerInstalled = true;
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
