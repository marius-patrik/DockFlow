import { browserCodecDecode } from '@dockflow/plugin-browser/functions/browser-url/browser-codec-decode';
import { browserPrefix } from '@dockflow/plugin-browser/functions/browser-url/browser-prefix';
import type { BrowserProfile } from '@dockflow/plugin-browser/functions/browser-url/browser-profile';

/** Proxied URL (absolute or path) -> real URL, or null when not proxied. */
export function unproxiedUrl(url: string): { url: string; profile: BrowserProfile } | null {
  let path = url;
  try {
    path = new URL(url).pathname;
  } catch {
    path = url.split(/[?#]/)[0] ?? url;
  }
  for (const profile of ['private', 'normal'] as const) {
    const prefix = browserPrefix(profile);
    if (path.startsWith(prefix)) {
      return { url: browserCodecDecode(path.slice(prefix.length)), profile };
    }
  }
  return null;
}
