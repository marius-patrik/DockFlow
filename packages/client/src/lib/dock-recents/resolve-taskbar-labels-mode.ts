export type TaskbarLabelsMode = 'never' | 'always' | 'when-full';

/** Stored booleans from the old toggle resolve true->always, false->never. */
export function resolveTaskbarLabelsMode(value: unknown): TaskbarLabelsMode {
  if (value === true || value === 'always') return 'always';
  if (value === 'when-full') return 'when-full';
  return 'never';
}
