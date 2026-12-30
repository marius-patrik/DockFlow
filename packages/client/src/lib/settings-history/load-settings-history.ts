import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { parseSettingsHistory } from './parse-settings-history';
import { STORAGE_KEY } from './settings-history-store';
import type { SettingsChange } from './settings-history-types';

export function loadSettingsHistory(): SettingsChange[] {
  // The scoped mirror is the only store: history belongs to one
  // server+account, with no unscoped injected-storage path.
  return parseSettingsHistory(readScopedMirror(STORAGE_KEY));
}
