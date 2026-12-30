import { BROWSER_BLOCKED_DOMAINS, BROWSER_BLOCKED_HOSTNAMES } from '../browser-blocklist';
import type { BrowserEngineConfig } from './browser-engine-config';
import { browserEngineState } from './browser-engine-state';
import { postToServiceWorker } from './post-to-service-worker';

export function sendBrowserConfig(config: BrowserEngineConfig) {
  browserEngineState.currentConfig = { ...config };
  postToServiceWorker({
    type: 'dockflow-browser:config',
    ...browserEngineState.currentConfig,
    blockedDomains: [...BROWSER_BLOCKED_DOMAINS, ...BROWSER_BLOCKED_HOSTNAMES],
  });
}
