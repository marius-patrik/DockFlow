import { accountMirrorKey } from '@dockflow/lib/account-epoch';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { parsePersistedChips } from './parse-persisted-chips';
import type { ContextItem } from '../context-bus-core';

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
