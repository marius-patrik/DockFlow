import { BROWSER_PREFIX, BROWSER_PRIVATE_PREFIX } from './browser-constants';
import type { BrowserProfile } from './browser-profile';

export function browserPrefix(profile: BrowserProfile): string {
  return profile === 'private' ? BROWSER_PRIVATE_PREFIX : BROWSER_PREFIX;
}
