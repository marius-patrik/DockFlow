import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { extractProfileBase } from './extract-profile-base';
import { parseSettingsHistory } from './parse-settings-history';
import { recordSettingsChanges } from './record-settings-changes';
import type { SettingsChange } from './settings-history-types';

const STORAGE_KEY = 'dockflow-settings-history-v1';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function loadSettingsHistory(storage?: StorageLike | null): SettingsChange[] {
  // No injected storage: the account-scoped mirror is the store. An
  // injected storage (tests, explicit callers) is honoured directly —
  // ignoring it silently lost every recorded entry.
  if (storage === undefined) return parseSettingsHistory(readScopedMirror(STORAGE_KEY));
  try {
    return parseSettingsHistory(storage?.getItem(STORAGE_KEY) ?? null);
  } catch (error) {
    ignoreCaughtError(
      'load settings history',
      error,
      'unreadable storage reads as an empty history',
    );
    return [];
  }
}

/** Record a snapshot diff; returns the stored history (newest first). */
export function recordSettingsHistory(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  source: SettingsChange['source'],
  storage?: StorageLike | null,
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
    if (storage === undefined) writeScopedMirror(STORAGE_KEY, JSON.stringify(next));
    else storage?.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // History is best-effort; a full/blocked store never blocks saving.
  }
  return next;
}
