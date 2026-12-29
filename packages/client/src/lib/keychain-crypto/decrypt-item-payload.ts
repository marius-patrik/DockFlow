import type { ItemPayload, KeychainItemType } from '../keychain-types';
import { decodeUtf8 } from './decode-utf8';
import { itemAad } from './item-aad';
import { openEnvelope } from './open-envelope';

export function decryptItemPayload(
  vaultKey: Uint8Array,
  itemId: string,
  type: KeychainItemType,
  encryptedPayload: string,
): ItemPayload {
  const plaintext = openEnvelope(vaultKey, encryptedPayload, itemAad(itemId, type));
  return JSON.parse(decodeUtf8(plaintext)) as ItemPayload;
}
