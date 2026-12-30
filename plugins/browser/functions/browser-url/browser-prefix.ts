import {
  BROWSER_PREFIX,
  BROWSER_PRIVATE_PREFIX,
} from '@dockflow/plugin-browser/functions/browser-url/browser-constants';
import type { BrowserProfile } from '@dockflow/plugin-browser/functions/browser-url/browser-profile';

export function browserPrefix(profile: BrowserProfile): string {
  return profile === 'private' ? BROWSER_PRIVATE_PREFIX : BROWSER_PREFIX;
}
