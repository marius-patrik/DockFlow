import { updateSettingsValues } from '@/lib/settings';
import type { WindowFocusMode } from '@/lib/window-manager/focus-policy';
import { setStrictFocusCleared } from './set-strict-focus-cleared';

export function setWindowFocusMode(mode: WindowFocusMode): WindowFocusMode {
  updateSettingsValues({ 'general.windowFocusMode': mode });
  if (mode !== 'strict') setStrictFocusCleared(false);
  return mode;
}
