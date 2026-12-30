import type { ErcSettings } from './schematic-types';

export function defaultErcSettings(): ErcSettings {
  return { severities: {}, exclusions: [], pinConflicts: {}, gridMm: 1.27 };
}
