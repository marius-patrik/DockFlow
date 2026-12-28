import { LABS_FLAGS } from '@/lib/labs/labs-flags';

/**
 * Resolve one Labs flag from a settings values record: an explicit
 * boolean wins, anything else (unset, junk from an imported profile)
 * falls back to the flag's registry default. Unknown ids resolve
 * false — a surface reading a flag that left the registry is off,
 * never accidentally on.
 */
export function labsFlagEnabled(values: Record<string, unknown>, id: string): boolean {
  const flag = LABS_FLAGS.find((entry) => entry.id === id);
  if (!flag) return false;
  const value = values[flag.key];
  return typeof value === 'boolean' ? value : flag.defaultEnabled;
}
