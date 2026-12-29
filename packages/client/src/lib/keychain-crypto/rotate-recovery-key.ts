import { bytesToBase64 } from './bytes-to-base64';
import { deriveRecoveryKek } from './derive-recovery-kek';
import { generateRecoveryKey } from './generate-recovery-key';
import { RECOVERY_AAD } from './keychain-aad';
import { randomBytes } from './random-bytes';
import { sealEnvelope } from './seal-envelope';

/** Issue a fresh recovery key and re-wrap; the old one stops working. */
export function rotateRecoveryKey(vaultKey: Uint8Array): {
  recoveryKeyDisplay: string;
  recoverySalt: string;
  recoveryWrappedKey: string;
} {
  const recovery = generateRecoveryKey();
  const recoverySalt = randomBytes(16);
  return {
    recoveryKeyDisplay: recovery.display,
    recoverySalt: bytesToBase64(recoverySalt),
    recoveryWrappedKey: sealEnvelope(
      deriveRecoveryKek(recovery.bytes, recoverySalt),
      vaultKey,
      RECOVERY_AAD,
    ),
  };
}
