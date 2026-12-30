import { defaultWindowsMeta } from '@/lib/window-manager/default-windows-meta';
import type { WindowsMeta } from '@/lib/window-manager/workspace-model';
import { windowsListeners } from './core';

export let windowsMeta: WindowsMeta = defaultWindowsMeta();

export function setWindowsMeta(next: WindowsMeta) {
  windowsMeta = next;
  for (const listener of windowsListeners) listener();
}
