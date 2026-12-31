import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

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
