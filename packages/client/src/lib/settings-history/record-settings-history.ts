import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { extractProfileBase } from './extract-profile-base';
import { loadSettingsHistory } from './load-settings-history';
import { recordSettingsChanges } from './record-settings-changes';
import { STORAGE_KEY } from './settings-history-store';
import type { SettingsChange } from './settings-history-types';

/** Record a snapshot diff; returns the stored history (newest first). */
export function recordSettingsHistory(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  source: SettingsChange['source'],
  at: string = new Date().toISOString(),
): SettingsChange[] {
  // Layer attribution reads the stack base the change lands on: the
  // after-record's base (a profile switch carries its new base), with
  // the before-record as fallback for patches that omit profile state.
  const profileBase =
    'appearance.profileState' in after ? extractProfileBase(after) : extractProfileBase(before);
  const next = recordSettingsChanges(loadSettingsHistory(), before, after, at, source, {
    defaults: SETTING_DEFAULTS,
    profileBase,
  });
  // History is best-effort; writeScopedMirror reports a full/blocked
  // store instead of throwing, so saving never blocks on it.
  writeScopedMirror(STORAGE_KEY, JSON.stringify(next));
  return next;
}
