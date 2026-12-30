import { emptyFocusHistory } from '@/lib/window-manager/empty-focus-history';

/** Focus history + strict-focus state, written by syncStore (layout-sync)
 * and the focus policy (layout-windows). */
export let focusHistory = emptyFocusHistory();

export function setFocusHistory(next: typeof focusHistory) {
  focusHistory = next;
}
