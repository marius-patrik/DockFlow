import type { KeychainItemType } from '../keychain-types';

export function itemAad(itemId: string, type: KeychainItemType): string {
  return `dockflow-keychain:item:v1:${itemId}:${type}`;
}
