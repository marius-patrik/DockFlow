import { clipboardManagerState } from './clipboard-manager-state';

export function closeClipboardManager() {
  clipboardManagerState.open = false;
  for (const listener of clipboardManagerState.listeners) listener();
}
