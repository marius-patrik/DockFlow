import { browserCodecEncode } from '@dockflow/plugin-browser/functions/browser-url/browser-codec-encode';
import { browserPrefix } from '@dockflow/plugin-browser/functions/browser-url/browser-prefix';
import type { BrowserProfile } from '@dockflow/plugin-browser/functions/browser-url/browser-profile';

/** Real URL -> same-origin proxied URL for the iframe. */
export function proxiedUrl(url: string, profile: BrowserProfile, origin = ''): string {
  return `${origin}${browserPrefix(profile)}${browserCodecEncode(url)}`;
}
