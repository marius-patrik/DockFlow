import type { KdfParams } from '../keychain-types';
import { bytesToBase64 } from './bytes-to-base64';
import { DEFAULT_KDF_PARAMS } from './default-kdf-params';
import { deriveKek } from './derive-kek';
import type { EncryptedExport } from './encrypted-export';
import { EXPORT_AAD } from './keychain-aad';
import { randomBytes } from './random-bytes';
import { sealEnvelope } from './seal-envelope';

export async function buildEncryptedExport(
  vaultKey: Uint8Array,
  items: EncryptedExport['items'],
  exportPassword: string,
  params: KdfParams = DEFAULT_KDF_PARAMS,
): Promise<EncryptedExport> {
  const kdfSalt = randomBytes(16);
  const kek = await deriveKek(exportPassword, kdfSalt, params);
  try {
    return {
      format: 'dockflow-keychain-export',
      version: 1,
      exportedAt: new Date().toISOString(),
      kdfSalt: bytesToBase64(kdfSalt),
      kdfParams: params,
      wrappedKey: sealEnvelope(kek, vaultKey, EXPORT_AAD),
      items,
    };
  } finally {
    kek.fill(0);
  }
}
