import type { DensitySurface } from './resolve-surface-density';

/** Settings key for one surface's density override. */
export function surfaceDensityKey(surface: DensitySurface): string {
  // Persisted settings key predates the Agent rename; keep it stable.
  if (surface === 'agent') return 'appearance.densityChat';
  return `appearance.density${(surface[0] ?? '').toUpperCase()}${surface.slice(1)}`;
}
