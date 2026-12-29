import type { SettingsLayer } from './settings-history-types';

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Which layer wins for a setting after a change (UX §15): resolution is
 * schema defaults -> profile stack base -> user overrides, where the
 * user layer is exactly the diff against the stack base (or the schema
 * default when the stack never set the key). Mirrors `userOverrides`
 * in theme-stack, so history attribution matches live resolution:
 * a value differing from that baseline is the user's override, a value
 * equal to a stack-set baseline is the profile's, and a value equal to
 * the untouched schema default is the default's.
 */
export function resolveWinningLayer(
  key: string,
  after: unknown,
  context: { defaults: Record<string, unknown>; profileBase: Record<string, unknown> },
): SettingsLayer {
  const inBase = key in context.profileBase;
  const baseline = inBase ? context.profileBase[key] : context.defaults[key];
  if (!sameValue(after, baseline)) return 'user';
  return inBase ? 'profile' : 'default';
}
