import { browserEngineState } from '@dockflow/plugin-browser/functions/browser-engine/browser-engine-state';

export function postToServiceWorker(message: unknown) {
  // The panel page ('/') is outside the SW scope ('/scramjet/'), so
  // navigator.serviceWorker.controller is null there; message the
  // registration's active worker directly.
  const worker = browserEngineState.activeWorker ?? navigator.serviceWorker?.controller;
  worker?.postMessage(message);
}
