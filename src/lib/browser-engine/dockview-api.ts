import type { DockviewLike } from './dockview-like';

export function dockviewApi(): DockviewLike | null {
  const api = (globalThis as { __dockflowApi?: DockviewLike }).__dockflowApi;
  return api ?? null;
}
