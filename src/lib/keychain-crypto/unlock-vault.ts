import type { VaultRecord } from '../keychain-types';
import { base64ToBytes } from './base64-to-bytes';
import { deriveKek } from './derive-kek';
import { VAULT_KEY_AAD } from './keychain-aad';
import { openEnvelope } from './open-envelope';

/** Unlock with the vault password. Throws when the password is wrong. */
export async function unlockVault(
  record: Pick<VaultRecord, 'kdfSalt' | 'kdfParams' | 'wrappedKey'>,
  password: string,
  onProgress?: (progress: number) => void,
): Promise<Uint8Array> {
  const kek = await deriveKek(
    password,
    base64ToBytes(record.kdfSalt),
    record.kdfParams,
    onProgress,
  );
  try {
    return openEnvelope(kek, record.wrappedKey, VAULT_KEY_AAD);
  } finally {
    kek.fill(0);
  }
}
