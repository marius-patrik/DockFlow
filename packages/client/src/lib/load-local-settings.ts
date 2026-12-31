import { accountMirrorKey } from '@/lib/account-mirror-key';
import { currentAccountId } from '@/lib/current-account-id';
import { defaultValues } from './default-values';
import { mergeWithDefaults } from './merge-with-defaults';
import { LOCAL_KEY, type StoredSettings } from './settings-values';

/**
 * The local mirror belongs to one account
 * (`dockflow-settings:<userId|anonymous>`, .agents/notes/plans/async-ownership.md):
 * switching account swaps to that account's copy, so one account's
 * settings never render for — or sync into — the next. The legacy
 * unkeyed copy migrates once: the first signed-in account claims it.
 */
export function loadLocalSettings(userId: string | null = currentAccountId()): StoredSettings {
  try {
    const key = accountMirrorKey(LOCAL_KEY, userId);
    let raw = localStorage.getItem(key);
    if (!raw && userId) {
      const legacy = localStorage.getItem(LOCAL_KEY);
      if (legacy) {
        localStorage.setItem(key, legacy);
        localStorage.removeItem(LOCAL_KEY);
        raw = legacy;
      }
    }
    if (!raw && !userId) raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return { values: defaultValues(), updatedAt: null };
    const parsed = JSON.parse(raw) as Partial<StoredSettings>;
    return {
      values: mergeWithDefaults(parsed.values),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return { values: defaultValues(), updatedAt: null };
  }
}
