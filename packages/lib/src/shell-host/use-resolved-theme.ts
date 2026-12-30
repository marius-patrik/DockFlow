import { useCallback, useSyncExternalStore } from 'react';
import { getShellHost } from './get-shell-host';

/** The shell's resolved light/dark theme, reactive (registered host). */
export function useResolvedTheme(): 'dark' | 'light' {
  const subscribe = useCallback(
    (listener: () => void) => getShellHost().subscribeResolvedTheme(listener),
    [],
  );
  return useSyncExternalStore(
    subscribe,
    () => getShellHost().resolvedTheme(),
    () => getShellHost().resolvedTheme(),
  );
}
