import { getShellHost } from '../shell-host/get-shell-host';
import { toast } from './ui/toast';

/**
 * One Undo toast shape for every mutation class (UX §12): past-tense
 * title naming what happened, one Undo action restoring the exact
 * previous state. A stable id per surface coalesces rapid edits
 * (context-menu tweaks) into one toast whose Undo still restores
 * the state before the burst, because callers pass the first
 * captured previous value.
 */
export function showUndoToast(title: string, onUndo: () => void, id?: string): void {
  toast.add({
    ...(id ? { id } : {}),
    type: 'success',
    title,
    actionProps: { children: getShellHost().translate('dataLoss.undo'), onClick: onUndo },
  });
}
