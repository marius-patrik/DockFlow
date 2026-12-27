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
    return new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`).hostname.toLowerCase();
  } catch {
    return null;
  }
}

// Common two-level public suffixes where the registrable domain has three
// labels (heuristic subset; a full public-suffix list would need a dep).
const TWO_LEVEL_SUFFIXES = new Set([
  'co.uk',
  'org.uk',
  'ac.uk',
  'com.au',
  'net.au',
  'org.au',
  'co.nz',
  'com.br',
  'com.cn',
  'com.tw',
  'com.hk',
  'co.jp',
  'co.kr',
  'co.in',
  'com.mx',
  'com.ar',
  'com.co',
  'com.pl',
  'com.tr',
  'co.za',
  'com.sg',
  'com.my',
  'co.id',
  'com.vn',
  'com.ph',
  'com.ng',
  'com.eg',
  'com.pk',
  'com.bd',
  'com.ua',
  'co.il',
  'com.sa',
]);

/** Registrable domain approximation: strips www + subdomains. */
export function registrableDomain(host: string): string {
  const labels = host
    .toLowerCase()
    .replace(/^www\./, '')
    .split('.')
    .filter(Boolean);
  if (labels.length <= 2) return labels.join('.');
  const lastTwo = labels.slice(-2).join('.');
  return TWO_LEVEL_SUFFIXES.has(lastTwo) ? labels.slice(-3).join('.') : lastTwo;
}

export type HostMatch = 'exact' | 'subdomain' | 'domain' | 'none';

/** How well an item URL matches the page host (best URL wins). */
export function matchHost(urls: string[], pageHost: string): HostMatch {
  const host = pageHost.toLowerCase();
  let best: HostMatch = 'none';
  for (const url of urls) {
    const itemHost = hostOf(url);
    if (!itemHost) continue;
    if (itemHost === host) return 'exact';
    if (host.endsWith(`.${itemHost}`) || itemHost.endsWith(`.${host}`)) best = 'subdomain';
    else if (best === 'none' && registrableDomain(itemHost) === registrableDomain(host)) {
      best = 'domain';
    }
  }
  return best;
}

const MATCH_RANK: Record<HostMatch, number> = { exact: 0, subdomain: 1, domain: 2, none: 3 };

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
    } catch {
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

/**
 * Page-side fill script: finds the visible username/password (and OTP)
 * inputs, sets values through the native setter so React/Vue forms notice,
 * and dispatches input/change events. Returns a JSON-serializable result
 * when evaluated. The payload is embedded — only inject into the page the
 * user approved, over the browser integration's trusted channel.
 */
export function buildFillScript(payload: FillPayload): string {
  return `(() => {
  const payload = ${JSON.stringify(payload)};
  const visible = (el) => {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none' && !el.disabled && !el.readOnly;
  };
  const setValue = (el, value) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const inputs = [...document.querySelectorAll('input')].filter(visible);
  const passwordInput = inputs.find((el) => el.type === 'password');
  const otpInput = inputs.find((el) =>
    el.autocomplete === 'one-time-code' ||
    /otp|totp|2fa|one-time|verification/i.test(el.name + ' ' + el.id + ' ' + (el.placeholder || '')));
  const usernameInput = inputs.find((el) =>
    el !== passwordInput && el !== otpInput &&
    (el.autocomplete === 'username' || el.autocomplete === 'email' || el.type === 'email' ||
     /user|email|login|account/i.test(el.name + ' ' + el.id + ' ' + (el.placeholder || ''))));
  const filled = [];
  if (usernameInput && payload.username) { setValue(usernameInput, payload.username); filled.push('username'); }
  if (passwordInput && payload.password) { setValue(passwordInput, payload.password); filled.push('password'); }
  if (otpInput && payload.totp) { setValue(otpInput, payload.totp); filled.push('totp'); }
  return { filled };
})()`;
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
