import type { HibpRange } from './hibp-range';
import { utf8 } from './utf8';

/**
 * SHA-1 the password locally and split into the 5-char prefix that may
 * leave the device and the suffix that never does (HIBP range API).
 */
export async function hibpRangeForPassword(password: string): Promise<HibpRange> {
  const digest = await crypto.subtle.digest('SHA-1', utf8(password) as BufferSource);
  const hex = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return { prefix: hex.slice(0, 5), suffix: hex.slice(5) };
}
