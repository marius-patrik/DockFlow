import type { SimulationResult } from './spice-types';

/** Operating-point node voltages for schematic annotation. */
export function operatingPointVoltages(result: SimulationResult): Record<string, number> {
  const voltages: Record<string, number> = {};
  for (const trace of [result.sweep, ...result.traces]) {
    const match = trace.name.match(/^v\((.+)\)$/i);
    if (match) voltages[match[1] as string] = trace.values[0] ?? 0;
  }
  return voltages;
}
