import type { DecryptedItem, VaultItemRecord, VaultRecord } from '../keychain-types';

export type VaultStatus = 'unknown' | 'no-vault' | 'locked' | 'unlocked';

export interface VaultState {
  status: VaultStatus;
  vault: VaultRecord | null;
  vaultKey: Uint8Array | null;
  records: VaultItemRecord[];
  items: DecryptedItem[];
  /**
   * Unlock epoch: increments on every lock, unlock, and vault identity
   * change. Async work captures it before awaiting and passes it back;
   * completions from an older epoch are dropped
   * (.agents/notes/requirements/async-ownership.md).
   */
  epoch: number;
  setVault: (vault: VaultRecord | null) => void;
  setRecords: (records: VaultItemRecord[]) => void;
  /** Applies only while `epoch` (when given) is current; returns applied. */
  unlock: (vaultKey: Uint8Array, items: DecryptedItem[], epoch?: number) => boolean;
  lock: () => void;
  /** Applies only while unlocked in `epoch` (when given). */
  upsertItem: (item: DecryptedItem, epoch?: number) => void;
  removeItem: (id: string, epoch?: number) => void;
}
