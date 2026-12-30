import { getSettingsValues } from '@/lib/get-settings-values';
import type { WindowFocusMode } from '@/lib/window-manager/focus-policy';
import { isWindowFocusMode } from '@/lib/window-manager/is-window-focus-mode';

export function windowFocusMode(): WindowFocusMode {
  const value = getSettingsValues()['general.windowFocusMode'];
  return isWindowFocusMode(value) ? value : 'click';
}
