import type { DockviewLike } from '@dockflow/plugin-browser/functions/browser-engine/dockview-like';

export function dockviewApi(): DockviewLike | null {
  const api = (globalThis as { __dockflowApi?: DockviewLike }).__dockflowApi;
  return api ?? null;
}
