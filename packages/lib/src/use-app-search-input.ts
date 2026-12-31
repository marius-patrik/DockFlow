import { useCallback, useSyncExternalStore } from 'react';
import { appSearchInputVisible } from './app-search-input-visible';
import { resolveAppSearchInputsMode } from './resolve-app-search-inputs';
import { useSetting } from './settings';
import { getShellHost } from './shell-host/get-shell-host';
import { useShellLayoutConfig } from './shell-host/use-shell-layout-config';
import { isShellElementVisible } from './shell-layout';

/**
 * Whether this app/panel renders its own search/filter input, per
 * general.appSearchInputs — independent of omnibar placement, so the
 * user can have the omnibar and app inputs both ('always'). The
 * omnibar location and shell layout reach lib through the shell host
 * (the app store stays in the client).
 */
export function useAppSearchInputVisible(): boolean {
  const mode = resolveAppSearchInputsMode(useSetting<string>('general.appSearchInputs'));
  const shellLayout = useShellLayoutConfig();
  const subscribe = useCallback(
    (listener: () => void) => getShellHost().subscribeOmnibarLocation(listener),
    [],
  );
  const omnibarLocation = useSyncExternalStore(
    subscribe,
    () => getShellHost().omnibarLocation(),
    () => getShellHost().omnibarLocation(),
  );
  const omnibarVisible =
    isShellElementVisible(shellLayout, 'omnibar') ||
    omnibarLocation === 'floating' ||
    omnibarLocation === 'activity-bar';
  return appSearchInputVisible(mode, omnibarVisible);
}
