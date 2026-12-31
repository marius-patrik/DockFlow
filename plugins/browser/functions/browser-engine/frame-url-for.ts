import { type BrowserProfile, proxiedUrl } from '@dockflow/plugin-browser/functions/browser-url';

export function frameUrlFor(url: string, profile: BrowserProfile): string {
  return proxiedUrl(url, profile, window.location.origin);
}
