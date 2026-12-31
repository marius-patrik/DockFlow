/**
 * Mode a preferred theme name implies: names containing "light"
 * resolve light, "dark" resolve dark, anything else defers to the
 * OS scheme (`systemMode`).
 */
export function preferredThemeMode(name: string, systemMode: 'dark' | 'light'): 'dark' | 'light' {
  const lower = name.toLowerCase();
  if (lower.includes('light')) return 'light';
  if (lower.includes('dark')) return 'dark';
  return systemMode;
}
