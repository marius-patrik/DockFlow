import type { VaultRecord } from '../keychain-types';
import { base64ToBytes } from './base64-to-bytes';
import { deriveRecoveryKek } from './derive-recovery-kek';
import { RECOVERY_AAD } from './keychain-aad';
import { openEnvelope } from './open-envelope';
import { parseRecoveryKey } from './parse-recovery-key';

/** Unlock with the recovery key. Throws when the key is wrong. */
export function unlockVaultWithRecoveryKey(
  record: Pick<VaultRecord, 'recoverySalt' | 'recoveryWrappedKey'>,
  recoveryKeyDisplay: string,
): Uint8Array {
  const recoveryBytes = parseRecoveryKey(recoveryKeyDisplay);
  const kek = deriveRecoveryKek(recoveryBytes, base64ToBytes(record.recoverySalt));
  try {
    return openEnvelope(kek, record.recoveryWrappedKey, RECOVERY_AAD);
  } finally {
    kek.fill(0);
    recoveryBytes.fill(0);
  }
}
