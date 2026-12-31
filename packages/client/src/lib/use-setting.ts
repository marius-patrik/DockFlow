import { useSyncExternalStore } from 'react';
import type { SettingKey } from '@/lib/settings-defaults';
import { settingsState } from './settings';
import { subscribeSettings } from './subscribe-settings';

/**
 * Live value of one setting. Snapshot is the value itself, so
 * useSyncExternalStore only re-renders when THIS key changes (Object.is) —
 * previously a global version counter re-rendered every subscriber in the
 * shell on any settings write.
 */
export function useSetting<T = unknown>(key: SettingKey): T {
  return useSyncExternalStore(
    subscribeSettings,
    () => settingsState.currentValues[key] as T,
    () => settingsState.currentValues[key] as T,
  );
}
