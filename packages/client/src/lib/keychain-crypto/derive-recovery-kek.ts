import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { utf8 } from './utf8';

export function deriveRecoveryKek(recoveryKeyBytes: Uint8Array, salt: Uint8Array): Uint8Array {
  return hkdf(sha256, recoveryKeyBytes, salt, utf8('dockflow-keychain:recovery-kek:v1'), 32);
}
