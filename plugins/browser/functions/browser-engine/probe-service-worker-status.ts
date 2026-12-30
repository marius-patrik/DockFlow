import { browserEngineState } from '@dockflow/plugin-browser/functions/browser-engine/browser-engine-state';
import type { ServiceWorkerStatus } from '@dockflow/plugin-browser/functions/browser-engine/service-worker-status';

export function probeServiceWorkerStatus(
  registration: ServiceWorkerRegistration,
): Promise<ServiceWorkerStatus | null> {
  const worker = registration.active ?? registration.waiting ?? registration.installing;
  if (!worker) return Promise.resolve(null);
  browserEngineState.activeWorker = worker;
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
