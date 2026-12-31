/** Read a string setting, falling back when unset or mistyped. */

export function settingString(value: unknown, fallback: string): string {
  return typeof value === 'string' && value ? value : fallback;
}
