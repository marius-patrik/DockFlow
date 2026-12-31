import { useCallback, useSyncExternalStore } from 'react';
import { getShellHost } from './get-shell-host';

/** The shell's zen mode, reactive (registered host). */
export function useZenMode(): boolean {
  const subscribe = useCallback(
    (listener: () => void) => getShellHost().subscribeZenMode(listener),
    [],
  );
  return useSyncExternalStore(
    subscribe,
    () => getShellHost().zenMode(),
    () => getShellHost().zenMode(),
  );
}
