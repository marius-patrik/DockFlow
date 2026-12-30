import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { type HostMatch, matchItemHostToPageHost } from './keychain-bridge-validation';
import { otpCode } from './keychain-otp';
import type { DecryptedItem, LoginPayload } from './keychain-types';

/**
 * Autofill: match login items to a page host, build the fill payload the
 * browser integration injects, and decide when to offer saving a new
 * login. Matching uses plaintext metadata (urls) so candidates can be
 * listed while locked; the password/TOTP only leave the vault after the
 * user picks an item in an unlocked vault.
 */

export function hostOf(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`).hostname
      .toLowerCase()
      .replace(/\.$/, '');
  } catch (error) {
    ignoreCaughtError('parse login host', error, 'an unparseable URL is the invalid-input outcome');
    return null;
  }
}

export type { HostMatch } from './keychain-bridge-validation';

/** How well an item URL matches the page host (best URL wins). */
export function matchHost(urls: string[], pageHost: string): HostMatch {
  let best: HostMatch = 'none';
  for (const url of urls) {
    const itemHost = hostOf(url);
    if (!itemHost) continue;
    const match = matchItemHostToPageHost(itemHost, pageHost);
    if (match === 'exact') return 'exact';
    if (match === 'subdomain') best = 'subdomain';
  }
  return best;
}

export const MATCH_RANK: Record<HostMatch, number> = { exact: 0, subdomain: 1, none: 2 };

/** Login items that match a host, best match first, favourites first. */
export function matchLoginsForHost(items: DecryptedItem[], pageHost: string): DecryptedItem[] {
  return items
    .filter((item) => item.record.type === 'login' && !item.record.trashedAt)
    .map((item) => ({ item, match: matchHost(item.record.urls, pageHost) }))
    .filter(({ match }) => match !== 'none')
    .sort(
      (a, b) =>
        MATCH_RANK[a.match] - MATCH_RANK[b.match] ||
        Number(b.item.record.favourite) - Number(a.item.record.favourite) ||
        a.item.record.title.localeCompare(b.item.record.title),
    )
    .map(({ item }) => item);
}

export interface FillPayload {
  itemId: string;
  title: string;
  username: string;
  password: string;
  /** Current TOTP code when the login has one, else null. */
  totp: string | null;
}

export function buildFillPayload(item: DecryptedItem): FillPayload {
  const payload = item.payload as LoginPayload;
  let totp: string | null = null;
  if (payload.totp?.secret) {
    try {
      totp = otpCode(payload.totp);
    } catch (error) {
      ignoreCaughtError('compute totp code', error, 'an invalid TOTP secret yields no code');
      totp = null;
    }
  }
  return {
    itemId: item.record.id,
    title: item.record.title,
    username: item.record.username,
    password: payload.password,
    totp,
  };
}

export interface SaveLoginCandidate {
  host: string;
  username: string;
  password: string;
  /** Existing item to update when the username already exists for the host. */
  existingItemId: string | null;
  /** 'new' = unknown login, 'changed' = known username, different password. */
  reason: 'new' | 'changed';
}

/**
 * Decide whether a submitted login should trigger the save prompt.
 * Returns null when the exact credentials are already stored.
 */
export function detectSaveCandidate(
  items: DecryptedItem[],
  host: string,
  username: string,
  password: string,
): SaveLoginCandidate | null {
  if (!host || !password) return null;
  const matches = matchLoginsForHost(items, host);
  const sameUser = matches.find(
    (item) => item.record.username.toLowerCase() === username.trim().toLowerCase(),
  );
  if (sameUser) {
    if ((sameUser.payload as LoginPayload).password === password) return null;
    return { host, username, password, existingItemId: sameUser.record.id, reason: 'changed' };
  }
  return { host, username, password, existingItemId: null, reason: 'new' };
}
