import type { KdfParams, KeychainItemType } from '../keychain-types';

/**
 * Password-protected export: the export password derives a KEK that wraps
 * the vault key; item ciphertexts are copied as-is, so an export can be
 * imported into any vault (the importer re-encrypts under its own key).
 */
export interface EncryptedExport {
  format: 'dockflow-keychain-export';
  version: 1;
  exportedAt: string;
  kdfSalt: string;
  kdfParams: KdfParams;
  wrappedKey: string;
  items: Array<{
    id: string;
    type: KeychainItemType;
    title: string;
    username: string;
    urls: string[];
    folder: string;
    tags: string[];
    favourite: boolean;
    encryptedPayload: string;
  }>;
}
