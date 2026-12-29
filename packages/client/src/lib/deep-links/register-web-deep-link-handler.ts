/**
 * Web-client deep-link handler (PLAN row 50): browsers only let a
 * page register `web+`-prefixed schemes, so the web client registers
 * `web+dockflow` pointing back at its own origin's `/link-handler`
 * fallback, which opens the link inside the client against the
 * current host. Where the browser allows no handler (or refuses),
 * this returns false and the `/link/…` spelling on the current host
 * remains the fallback — never a silent claim of registration.
 */
export interface ProtocolHandlerNavigator {
  registerProtocolHandler?: (scheme: string, url: string) => void;
}

export function registerWebDeepLinkHandler(
  nav: ProtocolHandlerNavigator = typeof navigator === 'undefined' ? {} : navigator,
  origin: string = typeof window === 'undefined' ? '' : window.location.origin,
): boolean {
  if (!nav.registerProtocolHandler || !origin) return false;
  try {
    nav.registerProtocolHandler('web+dockflow', `${origin}/link-handler?url=%s`);
    return true;
  } catch {
    return false;
  }
}
