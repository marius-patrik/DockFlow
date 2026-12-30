/**
 * Scramjet proxy prefix constants shared by panel, service worker and
 * inject script (the plain-JS copies in packages/client/assets/scramjet/ must match).
 *
 * Proxied documents live under the service-worker scope:
 *   normal profile:  /scramjet/p/<codec-encoded url>
 *   private profile: /scramjet/pv/<codec-encoded url>
 * The SW is served from /scramjet/sw.js so its scope covers both prefixes
 * without a Service-Worker-Allowed header.
 */

export const BROWSER_SW_PATH = '/scramjet/sw.js';
export const BROWSER_SW_SCOPE = '/scramjet/';
export const BROWSER_PREFIX = '/scramjet/p/';
export const BROWSER_PRIVATE_PREFIX = '/scramjet/pv/';
