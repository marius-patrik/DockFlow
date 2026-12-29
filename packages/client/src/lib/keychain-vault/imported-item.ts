import type { ItemPayload, KeychainItemType } from '../keychain-types';

export interface ImportedItem {
  type: KeychainItemType;
  title: string;
  username: string;
  urls: string[];
  folder: string;
  tags: string[];
  favourite: boolean;
  payload: ItemPayload;
}
