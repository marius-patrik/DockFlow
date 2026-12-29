import { browserCodecEncode } from './browser-codec-encode';
import { browserPrefix } from './browser-prefix';
import type { BrowserProfile } from './browser-profile';

/** Real URL -> same-origin proxied URL for the iframe. */
export function proxiedUrl(url: string, profile: BrowserProfile, origin = ''): string {
  return `${origin}${browserPrefix(profile)}${browserCodecEncode(url)}`;
}
