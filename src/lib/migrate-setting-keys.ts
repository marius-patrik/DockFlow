import { SETTING_KEY_ALIASES } from '@/lib/setting-key-aliases';

/**
 * Normalise renamed setting keys in a values record: an alias fills
 * its current key only when the current key is absent (an explicit
 * current value always wins), and the alias itself is dropped so
 * storage self-heals on the next save. Returns the input unchanged
 * (same reference) when no alias is present.
 */
export function migrateSettingKeys(values: Record<string, unknown>): Record<string, unknown> {
  let migrated: Record<string, unknown> | null = null;
  for (const [alias, current] of Object.entries(SETTING_KEY_ALIASES)) {
    if (!(alias in values)) continue;
    migrated ??= { ...values };
    if (!(current in migrated)) migrated[current] = migrated[alias];
    delete migrated[alias];
  }
  return migrated ?? values;
}
