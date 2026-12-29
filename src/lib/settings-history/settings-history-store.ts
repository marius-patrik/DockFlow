import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { extractProfileBase } from './extract-profile-base';
import { parseSettingsHistory } from './parse-settings-history';
import { recordSettingsChanges } from './record-settings-changes';
import type { SettingsChange } from './settings-history-types';

const STORAGE_KEY = 'dockflow-settings-history-v1';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadSettingsHistory(
  storage: StorageLike | null = defaultStorage(),
): SettingsChange[] {
  return parseSettingsHistory(readScopedMirror(STORAGE_KEY));
}

/** Record a snapshot diff; returns the stored history (newest first). */
export function recordSettingsHistory(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  source: SettingsChange['source'],
  storage: StorageLike | null = defaultStorage(),
  at: string = new Date().toISOString(),
): SettingsChange[] {
  // Layer attribution reads the stack base the change lands on: the
  // after-record's base (a profile switch carries its new base), with
  // the before-record as fallback for patches that omit profile state.
  const profileBase =
    'appearance.profileState' in after ? extractProfileBase(after) : extractProfileBase(before);
  const next = recordSettingsChanges(loadSettingsHistory(storage), before, after, at, source, {
    defaults: SETTING_DEFAULTS,
    profileBase,
  });
  try {
    writeScopedMirror(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // History is best-effort; a full/blocked store never blocks saving.
  }
  return next;
}
