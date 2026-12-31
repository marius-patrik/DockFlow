import { type LayoutBlob, useAppStore } from '@/store/app-store';
import { panelArea, sidebarArea } from './edge-areas';
import { api } from './set-api';
import { windowsMeta } from './set-windows-meta';

export function currentBlob(): LayoutBlob | null {
  if (!api) return null;
  const store = useAppStore.getState();
  return {
    version: 1,
    layout: api.toJSON(),
    floatingCoords: 'viewport',
    windows: windowsMeta,
    secondary: {
      open: panelArea.wantedOpen,
      location: store.secondaryLocation,
      ...(store.secondarySize > 0 ? { size: Math.round(store.secondarySize) } : {}),
    },
    secondarySidebar: {
      open: sidebarArea.wantedOpen,
      side: store.secondarySidebarSide,
      ...(store.secondarySidebarSize > 0 ? { size: Math.round(store.secondarySidebarSize) } : {}),
    },
  };
}
