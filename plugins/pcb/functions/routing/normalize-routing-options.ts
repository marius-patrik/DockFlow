import type { RoutingOptions } from './routing-types';

export function normalizeRoutingOptions(input: unknown): RoutingOptions {
  const raw = (input ?? {}) as Partial<RoutingOptions>;
  return {
    cornerMode: raw.cornerMode === '90' || raw.cornerMode === 'free' ? raw.cornerMode : '45',
    routerMode:
      raw.routerMode === 'shove' || raw.routerMode === 'walk-around' ? raw.routerMode : 'highlight',
    snapToPads: raw.snapToPads !== false,
    optimize: raw.optimize !== false,
    removeRedundant: raw.removeRedundant !== false,
    viaType:
      raw.viaType === 'blind' || raw.viaType === 'buried' || raw.viaType === 'microvia'
        ? raw.viaType
        : 'through',
  };
}
