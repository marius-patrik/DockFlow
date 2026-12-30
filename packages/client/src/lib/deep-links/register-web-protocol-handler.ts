import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
/**
 * Web-client protocol handler (PLAN row 50): where the browser allows
 * it, register `web+dockflow:` links to open this client on the
 * current host. Browsers only permit `web+`-prefixed schemes for
 * registerProtocolHandler, so the native `dockflow://` spelling stays
 * the Tauri app's registration; both spellings parse and execute
 * through the same DeepLinkHost flow. The handler URL carries the
 * clicked link in `?deepLink=%s`, which DeepLinkHost unwraps, strips
 * from the address bar and runs. Registration is the browser's call:
 * unsupported browsers and refused prompts return a named status and
 * the HTTPS `/link/…` spelling keeps working unchanged.
 */
export type WebProtocolHandlerStatus = 'registered' | 'unsupported' | 'refused';

export interface ProtocolHandlerNavigator {
  registerProtocolHandler?: (scheme: string, url: string) => void;
}

export function registerWebProtocolHandler(
  navigatorLike: ProtocolHandlerNavigator,
  origin: string,
): WebProtocolHandlerStatus {
  if (typeof navigatorLike.registerProtocolHandler !== 'function') return 'unsupported';
  let url: URL;
  try {
    url = new URL(origin);
  } catch (error) {
    ignoreCaughtError(
      'parse protocol-handler origin',
      error,
      'an unparseable origin is reported to the caller as refused',
    );
    return 'refused';
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return 'refused';
  try {
    navigatorLike.registerProtocolHandler('web+dockflow', `${url.origin}/?deepLink=%s`);
    return 'registered';
  } catch (error) {
    ignoreCaughtError(
      'register web protocol handler',
      error,
      'browser refusal is reported to the caller as refused; HTTPS links keep working',
    );
    return 'refused';
  }
}
