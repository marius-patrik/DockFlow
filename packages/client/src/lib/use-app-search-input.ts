import { appSearchInputVisible } from '@/lib/app-search-input-visible';
import { resolveAppSearchInputsMode } from '@/lib/resolve-app-search-inputs';
import { isShellElementVisible } from '@/lib/shell-layout';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';

/**
 * Whether this app/panel renders its own search/filter input, per
 * general.appSearchInputs — independent of omnibar placement, so the
 * user can have the omnibar and app inputs both ('always').
 */
export function useAppSearchInputVisible(): boolean {
  const mode = resolveAppSearchInputsMode(useSetting<string>('general.appSearchInputs'));
  const omnibarVisible = useAppStore(
    (state) =>
      isShellElementVisible(state.shellLayout, 'omnibar') ||
      state.omnibarLocation === 'floating' ||
      state.omnibarLocation === 'activity-bar',
  );
  return appSearchInputVisible(mode, omnibarVisible);
}
