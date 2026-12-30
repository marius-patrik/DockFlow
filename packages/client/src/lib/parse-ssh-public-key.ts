import { type ParsedSshKey, SSH_KEY_TYPES } from '@dockflow/lib/github-account';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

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
