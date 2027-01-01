import { useCallback, useSyncExternalStore } from 'react';
import { getShellHost } from './get-shell-host';

/** Shell layout edit mode, reactive (registered host). */
export function useShellEditMode(): boolean {
  const subscribe = useCallback(
    (listener: () => void) => getShellHost().subscribeShellEditMode(listener),
    [],
  );
  return useSyncExternalStore(
    subscribe,
    () => getShellHost().shellEditMode(),
    () => getShellHost().shellEditMode(),
  );
}
