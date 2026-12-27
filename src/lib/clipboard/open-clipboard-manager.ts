import { clipboardManagerState } from './clipboard-manager-state';

export function openClipboardManager() {
  clipboardManagerState.open = true;
  for (const listener of clipboardManagerState.listeners) listener();
}
