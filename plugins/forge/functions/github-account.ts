/**
 * Pure helpers for GitHub account settings (parity slice 10,
 * .agents/notes/requirements/github.md §1): SSH/GPG key shape validation, email
 * validation, sponsor tier formatting. Shared by the server router
 * (input validation) and the account UI (inline errors before submit).
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export const SSH_KEY_TYPES = [
  'ssh-ed25519',
  'ssh-rsa',
  'ecdsa-sha2-nistp256',
  'ecdsa-sha2-nistp384',
  'ecdsa-sha2-nistp521',
  'sk-ssh-ed25519@openssh.com',
  'sk-ecdsa-sha2-nistp256@openssh.com',
] as const;

export interface ParsedSshKey {
  type: string;
  /** Base64 blob, as pasted. */
  blob: string;
  comment: string;
  /** Approximate key size in bits from the decoded blob length. */
  bits: number | null;
}

/** Parse an OpenSSH public key line; null when it is not one. */
export function parseSshPublicKey(raw: string): ParsedSshKey | null {
  const parts = raw.trim().split(/\s+/);
  if (parts.length < 2) return null;
  const [type = '', blob = '', ...commentParts] = parts;
  if (!(SSH_KEY_TYPES as readonly string[]).includes(type)) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(blob) || blob.length < 40) return null;
  let bits: number | null = null;
  try {
    const decoded =
      typeof atob === 'function' ? atob(blob) : Buffer.from(blob, 'base64').toString('binary');
    // RSA modulus sits near the end of the blob; blob length is a
    // serviceable size estimate for display (2048/3072/4096 buckets).
    if (type === 'ssh-rsa') bits = decoded.length > 550 ? 4096 : decoded.length > 400 ? 3072 : 2048;
    else if (type.includes('ed25519')) bits = 256;
    else if (type.includes('521')) bits = 521;
    else if (type.includes('384')) bits = 384;
    else if (type.includes('256')) bits = 256;
  } catch (error) {
    ignoreCaughtError(
      'parse ssh public key',
      error,
      'an undecodable key blob reads as no key info',
    );
    return null;
  }
  return { type, blob, comment: commentParts.join(' '), bits };
}

export function isValidEmail(raw: string): boolean {
  const value = raw.trim();
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

/** True for an armored PGP public key block (what GitHub accepts). */
export function isArmoredGpgPublicKey(raw: string): boolean {
  const value = raw.trim();
  return (
    value.startsWith('-----BEGIN PGP PUBLIC KEY BLOCK-----') &&
    value.includes('-----END PGP PUBLIC KEY BLOCK-----') &&
    !value.includes('PRIVATE KEY')
  );
}

export function formatSponsorTier(monthlyPriceInDollars: number | null | undefined): string {
  if (!monthlyPriceInDollars) return 'Custom amount';
  return `$${monthlyPriceInDollars}/month`;
}

/** Short display form of a key blob: first/last groups, GitHub-style. */
export function shortenKeyBlob(blob: string): string {
  return blob.length <= 24 ? blob : `${blob.slice(0, 12)}…${blob.slice(-8)}`;
}
