import { useSyncExternalStore } from 'react';
import type { WindowModeState } from '@/lib/window-manager/window-mode';
import { getWindowModeState } from './get-window-mode-state';
import { windowModeListeners } from './windows';

export function useWindowModeState(): WindowModeState | null {
  return useSyncExternalStore(
    (listener) => {
      windowModeListeners.add(listener);
      return () => windowModeListeners.delete(listener);
    },
    getWindowModeState,
    getWindowModeState,
  );
}
