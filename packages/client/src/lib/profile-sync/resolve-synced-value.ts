/**
 * Precedence for one synced panel-state value: the account settings
 * record (Postgres-synced) wins when it holds a value; otherwise the
 * account-scoped local mirror is the migration source. `parse`
 * validates either shape and returns null for anything unusable, so
 * a corrupt copy on one side never masks a good copy on the other.
 */
export function resolveSyncedValue<T>(
  settingsValue: unknown,
  mirrorRaw: string | null,
  parse: (value: unknown) => T | null,
): { value: T | null; source: 'settings' | 'mirror' | 'none' } {
  if (settingsValue !== undefined && settingsValue !== null) {
    const parsed = parse(settingsValue);
    if (parsed !== null) return { value: parsed, source: 'settings' };
  }
  if (mirrorRaw !== null) {
    try {
      const parsed = parse(JSON.parse(mirrorRaw) as unknown);
      if (parsed !== null) return { value: parsed, source: 'mirror' };
    } catch {
      // Corrupt mirror JSON reads as no value; defaults apply.
    }
  }
  return { value: null, source: 'none' };
}
