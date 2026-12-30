import type { WindowsMeta } from './workspace-model';

export function defaultWindowsMeta(): WindowsMeta {
  return {
    workspaces: [{ id: 'ws-1', name: '1', blob: null, pendingPanels: [], tilingLayout: 'grid' }],
    activeWorkspaceId: 'ws-1',
    floatGeometry: {},
    alwaysOnTop: [],
    minimized: [],
    tilingLayout: 'grid',
    rules: [],
    sticky: [],
    showDesktopRestore: [],
    scratchpad: [],
    presets: [],
    displayZones: 'single',
    stackingOrder: [],
  };
}
