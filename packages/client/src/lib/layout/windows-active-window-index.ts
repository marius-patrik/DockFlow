import { api } from './set-api';
import type { WindowInfo } from './windows';

export function activeWindowIndex(windows: WindowInfo[]): number {
  const activeId = api?.activePanel?.id;
  const index = windows.findIndex((entry) => entry.panelIds.includes(activeId ?? ''));
  return Math.max(index, 0);
}
