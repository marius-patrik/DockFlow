import { cycleWindowFocusMode } from '@/lib/window-manager/cycle-window-focus-mode';
import type { WindowFocusMode } from '@/lib/window-manager/focus-policy';
import { setWindowFocusMode } from './set-window-focus-mode';
import { windowFocusMode } from './window-focus-mode';

export function cycleWindowFocusModeSetting(): WindowFocusMode {
  return setWindowFocusMode(cycleWindowFocusMode(windowFocusMode()));
}
