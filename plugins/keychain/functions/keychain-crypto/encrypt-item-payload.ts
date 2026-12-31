import type { ItemPayload, KeychainItemType } from '../keychain-types';
import { itemAad } from './item-aad';
import { sealEnvelope } from './seal-envelope';
import { utf8 } from './utf8';

export function encryptItemPayload(
  vaultKey: Uint8Array,
  itemId: string,
  type: KeychainItemType,
  payload: ItemPayload,
): string {
  return sealEnvelope(vaultKey, utf8(JSON.stringify(payload)), itemAad(itemId, type));
}
