import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { ContextItem } from '@dockflow/lib/context-bus-core';
import { parsePersistedChips } from './parse-persisted-chips';
import { persistedChipsKey } from './persisted-chips-key';
import type { ChipStorage } from './persisted-chips-storage';
import { defaultStorage } from './persisted-chips-storage-default-storage';

export function loadPersistedChips(
  storage: ChipStorage | null = defaultStorage(),
  now: number = Date.now(),
): ContextItem[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(persistedChipsKey());
    return raw === null ? [] : parsePersistedChips(JSON.parse(raw) as unknown, now);
  } catch (error) {
    ignoreCaughtError(
      'load persisted chips',
      error,
      'junk or unreadable storage reads as no persisted chips',
    );
    return [];
  }
}
