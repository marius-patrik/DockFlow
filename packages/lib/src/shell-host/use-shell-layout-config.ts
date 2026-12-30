import { useCallback, useSyncExternalStore } from 'react';
import { defaultShellLayout, type ShellLayoutConfig } from '../shell-layout';
import { getShellHost } from './get-shell-host';

/** Fallback before the client registers its store (headless/plugin tests). */
const fallbackConfig: ShellLayoutConfig = defaultShellLayout();

/** The shell layout config, reactive (registered host). */
export function useShellLayoutConfig(): ShellLayoutConfig {
  const subscribe = useCallback(
    (listener: () => void) => getShellHost().subscribeShellLayout(listener),
    [],
  );
  const getSnapshot = useCallback(
    () => getShellHost().shellLayoutState()?.config ?? fallbackConfig,
    [],
  );
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
