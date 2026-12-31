import type { ErcSettings } from '@dockflow/lib/pcb/schematic/schematic-types';

export function defaultErcSettings(): ErcSettings {
  return { severities: {}, exclusions: [], pinConflicts: {}, gridMm: 1.27 };
}
