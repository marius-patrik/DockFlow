/**
 * Pure validation for keychain bridge requests: host normalisation,
 * public-suffix awareness, autofill host matching, and passkey rpId
 * binding. Contract: .agents/requirements/browser-keychain-trust-boundary.md
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

// Two-level public suffixes: registrable domain has three labels.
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

// Private hosting suffixes: each subdomain is a different tenant, so the
// suffix itself is a public suffix for matching purposes
// (alice.github.io and bob.github.io are different sites).
const PRIVATE_SUFFIXES = new Set([
  'github.io',
  'gitlab.io',
  'netlify.app',
  'vercel.app',
  'pages.dev',
  'workers.dev',
  'herokuapp.com',
  'appspot.com',
  'firebaseapp.com',
  'web.app',
  's3.amazonaws.com',
  'azurewebsites.net',
  'blogspot.com',
  'wordpress.com',
  'tumblr.com',
  'githubusercontent.com',
  'r2.dev',
  'deno.dev',
  'fly.dev',
  'railway.app',
  'render.com',
  'surge.sh',
  'glitch.me',
  'repl.co',
  'replit.app',
  'codesandbox.io',
  'stackblitz.io',
]);

export const PUBLIC_SUFFIXES = new Set([...TWO_LEVEL_SUFFIXES, ...PRIVATE_SUFFIXES]);

/** Normalise a host: IDNA/punycode via URL, lowercase, no trailing dot. */
export function normalizeHost(host: string): string | null {
  const trimmed = host.trim().toLowerCase().replace(/\.$/, '');
  if (!trimmed || trimmed.includes('/') || trimmed.includes('@')) return null;
  try {
    const parsed = new URL(`https://${trimmed}`).hostname.replace(/\.$/, '');
    return parsed || null;
  } catch (error) {
    ignoreCaughtError('normalize host', error, 'an unparseable URL is the invalid-input outcome');
    return null;
  }
}

export function isPublicSuffix(host: string): boolean {
  const normalized = normalizeHost(host);
  return normalized !== null && PUBLIC_SUFFIXES.has(normalized);
}

/** Registrable domain: public suffix + one label. */
export function registrableDomain(host: string): string {
  const normalized = normalizeHost(host) ?? host.toLowerCase();
  const labels = normalized.split('.').filter(Boolean);
  if (labels.length <= 2) return labels.join('.');
  const lastTwo = labels.slice(-2).join('.');
  const lastThree = labels.slice(-3).join('.');
  if (PUBLIC_SUFFIXES.has(lastThree)) return labels.slice(-4).join('.');
  return PUBLIC_SUFFIXES.has(lastTwo) ? lastThree : lastTwo;
}

/** True when the host is a registrable domain or a subdomain of one. */
export function isRegistrableHost(host: string): boolean {
  const normalized = normalizeHost(host);
  if (!normalized) return false;
  if (normalized === 'localhost') return true;
  if (!normalized.includes('.')) return false;
  return !PUBLIC_SUFFIXES.has(normalized);
}

export type HostMatch = 'exact' | 'subdomain' | 'none';

/**
 * Autofill match: the item host equals the page host, or the page host
 * is a subdomain of the item host. Sibling subdomains, reverse
 * relations, and public-suffix item hosts stay unmatched.
 */
export function matchItemHostToPageHost(itemHost: string, pageHost: string): HostMatch {
  const item = normalizeHost(itemHost);
  const page = normalizeHost(pageHost);
  if (!item || !page || !isRegistrableHost(item)) return 'none';
  if (item === page) return 'exact';
  if (page.endsWith(`.${item}`)) return 'subdomain';
  return 'none';
}

/**
 * WebAuthn rpId binding: rpId equals the page host or is a
 * registrable-domain suffix of it, and rpId is itself registrable.
 */
export function rpIdValidForHost(rpId: string, pageHost: string): boolean {
  const rp = normalizeHost(rpId);
  const page = normalizeHost(pageHost);
  if (!rp || !page || !isRegistrableHost(rp)) return false;
  if (rp === 'localhost') return page === 'localhost';
  return page === rp || page.endsWith(`.${rp}`);
}

/**
 * Page identity gate: https pages, plus http on localhost for local
 * development. Returns the parsed URL or null.
 */
export function trustedPageUrl(url: string): URL | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:') return parsed;
    if (parsed.protocol === 'http:' && parsed.hostname === 'localhost') return parsed;
    return null;
  } catch (error) {
    ignoreCaughtError(
      'parse trusted page url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return null;
  }
}
