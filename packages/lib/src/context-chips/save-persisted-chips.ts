import type { ContextItem } from '@dockflow/lib/context-bus-core';
import { persistedChipsKey } from './persisted-chips-key';
import type { ChipStorage } from './persisted-chips-storage';
import { defaultStorage } from './persisted-chips-storage-default-storage';

export function savePersistedChips(
  chips: ContextItem[],
  storage: ChipStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    if (chips.length === 0) {
      storage.removeItem(persistedChipsKey());
    } else {
      storage.setItem(persistedChipsKey(), JSON.stringify(chips));
    }
  } catch {
    // Quota/private mode: chips stay in memory for this session.
  }
}
