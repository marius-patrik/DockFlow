import { base64ToBytes } from './base64-to-bytes';
import { deriveKek } from './derive-kek';
import type { EncryptedExport } from './encrypted-export';
import { EXPORT_AAD } from './keychain-aad';
import { openEnvelope } from './open-envelope';

/** Recover the export's vault key; throws on a wrong export password. */
export async function openEncryptedExport(
  data: EncryptedExport,
  exportPassword: string,
): Promise<Uint8Array> {
  const kek = await deriveKek(exportPassword, base64ToBytes(data.kdfSalt), data.kdfParams);
  try {
    return openEnvelope(kek, data.wrappedKey, EXPORT_AAD);
  } finally {
    kek.fill(0);
  }
}
