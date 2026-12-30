import { accountMirrorKey } from '@dockflow/lib/account-epoch';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { ContextItem } from '@dockflow/lib/context-bus-core';
import { parsePersistedChips } from './parse-persisted-chips';

/**
 * Account-scoped persistence for @-context chips (TODO row 63):
 * chips attached to the composer survive panel close and reload,
 * like the draft text beside them, and an account switch never
 * surfaces the previous account's chips. Storage failures are
 * silent — recovery is a convenience, never a crash.
 */

export const CONTEXT_CHIPS_STORAGE_KEY = 'dockflow-context-chips-v1';

/** Minimal storage surface, injectable for tests. */
export interface ChipStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function defaultStorage(): ChipStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch (error) {
    ignoreCaughtError(
      'open chip storage',
      error,
      'private-mode storage refusal leaves chips in-memory only',
    );
    return null;
  }
}

/** The current account's chip key; changes on account/server switch. */
export function persistedChipsKey(): string {
  return accountMirrorKey(CONTEXT_CHIPS_STORAGE_KEY);
}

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
