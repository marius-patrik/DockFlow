import { useSyncExternalStore } from 'react';
import type { WindowsMeta } from '@/lib/window-manager/workspace-model';
import { windowsListeners } from './core';
import { getWindowsMeta } from './get-windows-meta';

export function useWindowsMeta(): WindowsMeta {
  return useSyncExternalStore(
    (listener) => {
      windowsListeners.add(listener);
      return () => windowsListeners.delete(listener);
    },
    getWindowsMeta,
    getWindowsMeta,
  );
}
