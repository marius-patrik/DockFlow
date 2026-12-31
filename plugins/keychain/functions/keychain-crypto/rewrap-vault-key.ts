import type { KdfParams, VaultRecord } from '../keychain-types';
import { bytesToBase64 } from './bytes-to-base64';
import { DEFAULT_KDF_PARAMS } from './default-kdf-params';
import { deriveKek } from './derive-kek';
import { VAULT_KEY_AAD } from './keychain-aad';
import { randomBytes } from './random-bytes';
import { sealEnvelope } from './seal-envelope';

/** Re-wrap the vault key under a new password (fresh salt). */
export async function rewrapVaultKey(
  vaultKey: Uint8Array,
  newPassword: string,
  params: KdfParams = DEFAULT_KDF_PARAMS,
): Promise<Pick<VaultRecord, 'kdfSalt' | 'kdfParams' | 'wrappedKey'>> {
  const kdfSalt = randomBytes(16);
  const kek = await deriveKek(newPassword, kdfSalt, params);
  try {
    return {
      kdfSalt: bytesToBase64(kdfSalt),
      kdfParams: params,
      wrappedKey: sealEnvelope(kek, vaultKey, VAULT_KEY_AAD),
    };
  } finally {
    kek.fill(0);
  }
}
