import type { FocusHistory } from './focus-policy';

export function emptyFocusHistory(): FocusHistory {
  return { entries: [], index: -1 };
}
