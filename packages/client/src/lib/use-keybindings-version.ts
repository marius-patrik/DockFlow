import { useSyncExternalStore } from 'react';
import { keybindingsState, listeners } from './keybindings';

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Re-render when commands/bindings change (menus, palette, settings). */
export function useKeybindingsVersion(): number {
  return useSyncExternalStore(
    subscribe,
    () => keybindingsState.version,
    () => keybindingsState.version,
  );
}
