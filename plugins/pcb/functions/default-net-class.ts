import type { NetClass } from './board-setup';

export function defaultNetClass(name = 'Default'): NetClass {
  return {
    name,
    clearance: 0.2,
    trackWidth: 0.25,
    viaDiameter: 0.6,
    viaDrill: 0.3,
    diffPairWidth: 0.2,
    diffPairGap: 0.2,
    priority: 0,
    patterns: [],
    members: [],
  };
}
