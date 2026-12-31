import type { SimulationSetup } from './spice';

/**
 * Validate an unknown synced/mirrored simulation-setup list; null
 * when unusable. Entries keep their stored shape (analysis, models,
 * probes, options preset, directives) so restore round-trips.
 */
export function parseSimulationSetups(value: unknown): SimulationSetup[] | null {
  if (!Array.isArray(value)) return null;
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
    const setup = entry as Record<string, unknown>;
    if (typeof setup.name !== 'string' || !setup.name) return null;
    if (!setup.analysis || typeof setup.analysis !== 'object') return null;
    if (!Array.isArray(setup.models) || !Array.isArray(setup.probes)) return null;
    if (typeof setup.optionsPreset !== 'string') return null;
    if (!Array.isArray(setup.directives)) return null;
  }
  return value as SimulationSetup[];
}
