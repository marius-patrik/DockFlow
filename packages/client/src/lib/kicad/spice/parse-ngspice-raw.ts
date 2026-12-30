import type { SimulationResult, WaveformTrace } from './spice-types';

/** Parse ngspice ASCII raw (`set filetype=ascii; write`). */
export function parseNgspiceRaw(text: string): SimulationResult {
  const lines = text.split('\n');
  let plotName = '';
  let complex = false;
  const variables: Array<{ name: string; unit: string }> = [];
  let inVariables = false;
  let inValues = false;
  const rows: Array<Array<[number, number]>> = [];
  let current: Array<[number, number]> = [];
  for (const line of lines) {
    if (line.startsWith('Plotname:')) plotName = line.slice(9).trim();
    else if (line.startsWith('Flags:')) complex = line.includes('complex');
    else if (line.startsWith('Variables:')) inVariables = true;
    else if (line.startsWith('Values:')) {
      inVariables = false;
      inValues = true;
    } else if (inVariables) {
      const match = line.match(/^\s*\d+\s+(\S+)\s+(\S+)/);
      if (match) variables.push({ name: match[1] as string, unit: match[2] as string });
    } else if (inValues) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const indexed = trimmed.match(/^\d+\s+(.+)$/);
      const payload = indexed ? (indexed[1] as string) : trimmed;
      if (indexed && current.length > 0) {
        rows.push(current);
        current = [];
      }
      const [real, imag] = payload.split(',').map((part) => Number(part));
      current.push([real ?? 0, complex ? (imag ?? 0) : 0]);
    }
  }
  if (current.length > 0) rows.push(current);
  const traces: WaveformTrace[] = variables.map((variable, index) => ({
    name: variable.name,
    unit: variable.unit,
    values: rows.map((row) => row[index]?.[0] ?? 0),
    ...(complex ? { imaginary: rows.map((row) => row[index]?.[1] ?? 0) } : {}),
  }));
  const [sweep, ...rest] = traces;
  return {
    plotName,
    sweep: sweep ?? { name: 'index', unit: '', values: rows.map((_, i) => i) },
    traces: rest,
  };
}
