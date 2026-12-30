import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
export type SiteIdentityKind = 'secure' | 'insecure' | 'local' | 'internal' | 'unknown';

export interface SiteIdentity {
  kind: SiteIdentityKind;
  /** Host shown beside the lock/identity icon; empty for internal pages. */
  host: string;
  origin: string;
}

const LOCAL_HOST = /^(localhost|127(?:\.\d{1,3}){3}|::1|.*\.local)$/i;

/**
 * Identity of the page in the address bar: HTTPS is secure, plain HTTP
 * is insecure, loopback/LAN names are local (never dressed up as
 * secure), and about: pages are internal. Unparseable input is unknown
 * rather than guessed.
 */
export function siteIdentity(url: string): SiteIdentity {
  if (!url || url === 'about:newtab' || url === 'about:blank') {
    return { kind: 'internal', host: '', origin: '' };
  }
  try {
    const parsed = new URL(url);
    if (
      parsed.protocol === 'about:' ||
      parsed.protocol === 'data:' ||
      parsed.protocol === 'blob:'
    ) {
      return { kind: 'internal', host: '', origin: '' };
    }
    const host = parsed.hostname;
    if (LOCAL_HOST.test(host)) return { kind: 'local', host, origin: parsed.origin };
    if (parsed.protocol === 'https:') return { kind: 'secure', host, origin: parsed.origin };
    if (parsed.protocol === 'http:') return { kind: 'insecure', host, origin: parsed.origin };
    return { kind: 'unknown', host, origin: parsed.origin };
  } catch (error) {
    ignoreCaughtError(
      'parse site identity',
      error,
      'an unparseable address reads as unknown identity',
    );
    return { kind: 'unknown', host: '', origin: '' };
  }
}
