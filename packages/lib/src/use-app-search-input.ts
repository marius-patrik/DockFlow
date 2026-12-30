import { useCallback, useSyncExternalStore } from 'react';
import { appSearchInputVisible } from './app-search-input-visible';
import { resolveAppSearchInputsMode } from './resolve-app-search-inputs';
import { useSetting } from './settings';
import { getShellHost } from './shell-host/get-shell-host';

/**
 * Whether this app/panel renders its own search/filter input, per
 * general.appSearchInputs — independent of omnibar placement, so the
 * user can have the omnibar and app inputs both ('always'). Omnibar
 * visibility reaches lib through the shell host (the app store stays
 * in the client).
 */
export function useAppSearchInputVisible(): boolean {
  const mode = resolveAppSearchInputsMode(useSetting<string>('general.appSearchInputs'));
  const subscribe = useCallback(
    (listener: () => void) => getShellHost().subscribeOmnibarVisible(listener),
    [],
  );
  const omnibarVisible = useSyncExternalStore(
    subscribe,
    () => getShellHost().omnibarVisible(),
    () => getShellHost().omnibarVisible(),
  );
  return appSearchInputVisible(mode, omnibarVisible);
}
