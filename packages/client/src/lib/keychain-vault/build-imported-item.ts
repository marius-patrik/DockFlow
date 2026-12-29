import type { ItemPayload, KeychainItemType } from '../keychain-types';
import type { ImportedItem } from './imported-item';

export function buildImportedItem(
  partial: Partial<ImportedItem> & { type: KeychainItemType; payload: ItemPayload },
): ImportedItem {
  return {
    title: '',
    username: '',
    urls: [],
    folder: '',
    tags: [],
    favourite: false,
    ...partial,
  };
}
