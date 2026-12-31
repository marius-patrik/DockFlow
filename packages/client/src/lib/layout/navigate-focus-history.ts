import { pruneFocusHistory } from '@/lib/window-manager/prune-focus-history';
import { stepFocusHistory } from '@/lib/window-manager/step-focus-history';
import { activatePanelById } from './activate-panel-by-id';
import { raiseFloatingWindow } from './raise-floating-window';
import { api } from './set-api';
import { focusHistory, setFocusHistory } from './set-focus-history';
import { setNavigatingFocusHistory } from './set-navigating-focus-history';
import { setStrictFocusCleared } from './set-strict-focus-cleared';

/** Back/forward through focus history (skips closed panels). */
export function navigateFocusHistory(delta: -1 | 1): boolean {
  if (!api) return false;
  setFocusHistory(pruneFocusHistory(focusHistory, (id) => Boolean(api?.getPanel(id))));
  const stepped = stepFocusHistory(focusHistory, delta, (id) => Boolean(api?.getPanel(id)));
  if (!stepped.panelId) return false;
  setFocusHistory(stepped.history);
  setStrictFocusCleared(false);
  setNavigatingFocusHistory(true);
  try {
    activatePanelById(stepped.panelId);
    raiseFloatingWindow(stepped.panelId);
  } finally {
    setNavigatingFocusHistory(false);
  }
  return true;
}
