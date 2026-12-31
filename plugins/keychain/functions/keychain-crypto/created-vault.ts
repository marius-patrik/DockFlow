import type { VaultRecord } from '../keychain-types';

export interface CreatedVault {
  vaultKey: Uint8Array;
  recoveryKeyDisplay: string;
  record: Omit<VaultRecord, 'id' | 'createdAt' | 'updatedAt'>;
}
