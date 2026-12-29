import { clipboardManagerState } from './clipboard-manager-state';

export function getLastEditable(): HTMLElement | null {
  return clipboardManagerState.lastEditable && document.contains(clipboardManagerState.lastEditable)
    ? clipboardManagerState.lastEditable
    : null;
}
