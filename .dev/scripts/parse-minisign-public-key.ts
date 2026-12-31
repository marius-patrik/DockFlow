import type { MinisignPublicKey } from './minisign-verify';
import { unwrapMinisignFile } from './minisign-verify-unwrap-minisign-file';

export function parseMinisignPublicKey(input: string): MinisignPublicKey {
  const lines = unwrapMinisignFile(input, 'public key');
  const blob = Buffer.from(lines[1] as string, 'base64');
  if (blob.length !== 42 || blob.subarray(0, 2).toString('utf8') !== 'Ed') {
    throw new Error('public key payload is not a minisign Ed25519 key (expected 42 bytes, "Ed")');
  }
  return { keyId: blob.subarray(2, 10).toString('hex'), key: blob.subarray(10, 42) };
}
