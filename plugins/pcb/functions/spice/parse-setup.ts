import type { SimulationSetup } from './simulation-types';

export function parseSetup(text: string): SimulationSetup {
  const parsed = JSON.parse(text) as Partial<SimulationSetup>;
  return {
    name: typeof parsed.name === 'string' ? parsed.name : 'Setup',
    analysis: parsed.analysis ?? { kind: 'op' },
    models: Array.isArray(parsed.models) ? parsed.models : [],
    probes: Array.isArray(parsed.probes) ? parsed.probes : [],
    optionsPreset: parsed.optionsPreset ?? 'default',
    directives: Array.isArray(parsed.directives) ? parsed.directives : [],
  };
}
