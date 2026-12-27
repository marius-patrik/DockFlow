import type { KdfParams } from '../keychain-types';
import { bytesToBase64 } from './bytes-to-base64';
import type { CreatedVault } from './created-vault';
import { DEFAULT_KDF_PARAMS } from './default-kdf-params';
import { deriveKek } from './derive-kek';
import { deriveRecoveryKek } from './derive-recovery-kek';
import { generateRecoveryKey } from './generate-recovery-key';
import { RECOVERY_AAD, VAULT_KEY_AAD } from './keychain-aad';
import { randomBytes } from './random-bytes';
import { sealEnvelope } from './seal-envelope';

/** Create a fresh vault: random vault key wrapped by password + recovery key. */
export async function createVault(
  password: string,
  params: KdfParams = DEFAULT_KDF_PARAMS,
  onProgress?: (progress: number) => void,
): Promise<CreatedVault> {
  const vaultKey = randomBytes(32);
  const kdfSalt = randomBytes(16);
  const kek = await deriveKek(password, kdfSalt, params, onProgress);
  const recovery = generateRecoveryKey();
  const recoverySalt = randomBytes(16);
  const record: CreatedVault['record'] = {
    kdfSalt: bytesToBase64(kdfSalt),
    kdfParams: params,
    wrappedKey: sealEnvelope(kek, vaultKey, VAULT_KEY_AAD),
    recoverySalt: bytesToBase64(recoverySalt),
    recoveryWrappedKey: sealEnvelope(
      deriveRecoveryKek(recovery.bytes, recoverySalt),
      vaultKey,
      RECOVERY_AAD,
    ),
  };
  kek.fill(0);
  return { vaultKey, recoveryKeyDisplay: recovery.display, record };
}
