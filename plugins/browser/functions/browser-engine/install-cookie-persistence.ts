import { removeScopedMirror } from '@dockflow/lib/account-mirror/remove-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { browserEngineState } from '@dockflow/plugin-browser/functions/browser-engine/browser-engine-state';
import { COOKIE_STORAGE_KEY } from '@dockflow/plugin-browser/functions/browser-engine/storage-keys';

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
        if (data.dump) writeScopedMirror(COOKIE_STORAGE_KEY, data.dump);
        else removeScopedMirror(COOKIE_STORAGE_KEY);
      } catch {
        // Storage full/blocked: cookies live in the SW until it restarts.
      }
    }
  });
}
