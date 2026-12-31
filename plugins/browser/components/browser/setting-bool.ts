/** Read a boolean setting, falling back when unset or mistyped. */

export function settingBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}
