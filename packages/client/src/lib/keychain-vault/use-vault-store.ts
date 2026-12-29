import { create } from 'zustand';
import type { VaultState } from './vault-state';

/**
 * Vault session state (memory only — never persisted). The vault key and
 * decrypted payloads exist only while unlocked; `lock()` zeroes the key
 * bytes and drops every decrypted payload. Item metadata records are kept
 * while locked so the list/search still render.
 */

export const useVaultStore = create<VaultState>()((set, get) => ({
  status: 'unknown',
  vault: null,
  vaultKey: null,
  records: [],
  items: [],
  epoch: 0,
  setVault: (vault) =>
    set((state) => {
      // Same vault id (wrapped-key / recovery rotation): the unlocked
      // session and its key/plaintext carry over.
      if (vault && state.vault && vault.id === state.vault.id) {
        return { vault, status: state.status === 'unlocked' ? 'unlocked' : 'locked' };
      }
      // Vault identity changed (or cleared): key material and decrypted
      // plaintext belong to the old vault — zero and drop them, land
      // locked. Records are the old vault's metadata; refresh replaces.
      state.vaultKey?.fill(0);
      return {
        vault,
        status: vault ? 'locked' : 'no-vault',
        vaultKey: null,
        items: [],
        records: [],
        epoch: state.epoch + 1,
      };
    }),
  setRecords: (records) => set({ records }),
  unlock: (vaultKey, items, epoch) => {
    const state = get();
    if (!state.vault || (epoch !== undefined && epoch !== state.epoch)) {
      // A slow unlock finishing after a lock / vault change: drop it
      // and zero the key it derived.
      if (vaultKey !== state.vaultKey) vaultKey.fill(0);
      return false;
    }
    set({ status: 'unlocked', vaultKey, items, epoch: state.epoch + 1 });
    return true;
  },
  lock: () => {
    get().vaultKey?.fill(0);
    set((state) => ({
      status: state.vault ? 'locked' : 'no-vault',
      vaultKey: null,
      items: [],
      epoch: state.epoch + 1,
    }));
  },
  upsertItem: (item, epoch) =>
    set((state) => {
      // Plaintext only ever lands in the unlock epoch that produced it:
      // a write completing after lock/vault-change is a no-op here (the
      // server row stands; next unlock decrypts it fresh).
      if (state.status !== 'unlocked' || (epoch !== undefined && epoch !== state.epoch)) {
        return state;
      }
      return {
        items: state.items.some((entry) => entry.record.id === item.record.id)
          ? state.items.map((entry) => (entry.record.id === item.record.id ? item : entry))
          : [...state.items, item],
        records: state.records.some((entry) => entry.id === item.record.id)
          ? state.records.map((entry) => (entry.id === item.record.id ? item.record : entry))
          : [...state.records, item.record],
      };
    }),
  removeItem: (id, epoch) =>
    set((state) => {
      if (epoch !== undefined && epoch !== state.epoch) return state;
      return {
        items: state.items.filter((entry) => entry.record.id !== id),
        records: state.records.filter((entry) => entry.id !== id),
      };
    }),
}));
