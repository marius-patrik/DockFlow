import type { SealedShare } from './keychain-share';

/** Share link: token + key ride in the fragment, never in the query. */
export function buildKeychainShareLink(origin: string, sealed: SealedShare): string {
  return `${origin}/#keychain-share=${sealed.token}.${sealed.shareKey}`;
}
