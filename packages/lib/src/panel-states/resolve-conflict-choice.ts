/** Conflict choice (UX §3): visible content resolves by explicit user choice. */
export type ConflictChoice = 'mine' | 'theirs' | 'keep-both';

export interface ConflictResolution<T> {
  choice: ConflictChoice;
  /** The version that becomes current. */
  current: T;
  /** The other version, preserved for keep-both / undo; null when identical. */
  preserved: T | null;
}

export function resolveConflictChoice<T>(
  mine: T,
  theirs: T,
  choice: ConflictChoice,
): ConflictResolution<T> {
  if (choice === 'theirs') return { choice, current: theirs, preserved: mine };
  if (choice === 'keep-both') return { choice, current: mine, preserved: theirs };
  return { choice, current: mine, preserved: theirs };
}
