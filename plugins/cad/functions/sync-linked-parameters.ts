import type { CadDesign } from '../cad-types';

/**
 * Sync linked parameters from spreadsheet values keyed
 * `source!cell` (server sheet read). Missing cells are reported,
 * never silently zeroed; expression parameters stay expression-led.
 */
export function syncLinkedParameters(
  design: CadDesign,
  values: Record<string, number>,
): { document: CadDesign; updated: string[]; missing: string[] } {
  const updated: string[] = [];
  const missing: string[] = [];
  const parameters = (design.parameters ?? []).map((parameter) => {
    if (!parameter.link) return parameter;
    const key = `${parameter.link.source}!${parameter.link.cell}`;
    const value = values[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      missing.push(`${parameter.name} (${key})`);
      return parameter;
    }
    updated.push(parameter.name);
    return { ...parameter, value, expression: undefined };
  });
  return { document: { ...design, parameters }, updated, missing };
}
