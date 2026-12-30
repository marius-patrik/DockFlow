import {
  BROWSER_BLOCKED_DOMAINS,
  BROWSER_BLOCKED_HOSTNAMES,
} from '@dockflow/plugin-browser/functions/browser-blocklist';
import type { BrowserEngineConfig } from '@dockflow/plugin-browser/functions/browser-engine/browser-engine-config';
import { browserEngineState } from '@dockflow/plugin-browser/functions/browser-engine/browser-engine-state';
import { postToServiceWorker } from '@dockflow/plugin-browser/functions/browser-engine/post-to-service-worker';

export function sendBrowserConfig(config: BrowserEngineConfig) {
  browserEngineState.currentConfig = { ...config };
  postToServiceWorker({
    type: 'dockflow-browser:config',
    ...browserEngineState.currentConfig,
    blockedDomains: [...BROWSER_BLOCKED_DOMAINS, ...BROWSER_BLOCKED_HOSTNAMES],
  });
}
