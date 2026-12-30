import { useCallback, useSyncExternalStore } from 'react';
import { getShellHost } from './get-shell-host';

/** The shell element selected in layout edit mode, reactive. */
export function useSelectedShellInstance(): string | null {
  const subscribe = useCallback(
    (listener: () => void) => getShellHost().subscribeSelectedShellInstance(listener),
    [],
  );
  const getSnapshot = useCallback(() => getShellHost().selectedShellInstance(), []);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
