/**
 * Split a field name/id into lowercase word tokens, breaking on
 * separators and camelCase humps: `authEmail` and `auth-email`
 * both become ['auth', 'email'] (UX phase 29).
 */
export function fieldNameTokens(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}
