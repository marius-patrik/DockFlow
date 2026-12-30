import { ALL_BLOCKED } from '@dockflow/plugin-browser/functions/browser-blocklist';

/** True when `hostname` is a blocked domain or a subdomain of one. */
export function isBlockedHostname(hostname: string, extra: readonly string[] = []): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (!host) return false;
  for (const domain of [...ALL_BLOCKED, ...extra]) {
    const blocked = domain.toLowerCase();
    if (host === blocked || host.endsWith(`.${blocked}`)) return true;
  }
  return false;
}
