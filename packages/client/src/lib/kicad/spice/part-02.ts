import type {
  OptionsPreset,
  SimAnalysis,
  SimModelAssignment,
  SimProbe,
  SimulationResult,
  WaveformTrace,
} from './part-01';
import { formatSpiceValue, parseSpiceValue } from './part-01';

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

/** Operating-point node voltages for schematic annotation. */
export function operatingPointVoltages(result: SimulationResult): Record<string, number> {
  const voltages: Record<string, number> = {};
  for (const trace of [result.sweep, ...result.traces]) {
    const match = trace.name.match(/^v\((.+)\)$/i);
    if (match) voltages[match[1] as string] = trace.values[0] ?? 0;
  }
  return voltages;
}

// ------------------------------------------------------------ waveforms

export interface TraceMeasurements {
  min: number;
  max: number;
  peakToPeak: number;
  average: number;
  rms: number;
  final: number;
}

export function measureTrace(values: number[]): TraceMeasurements {
  if (values.length === 0) return { min: 0, max: 0, peakToPeak: 0, average: 0, rms: 0, final: 0 };
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let sum = 0;
  let squares = 0;
  for (const value of values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
    sum += value;
    squares += value * value;
  }
  return {
    min,
    max,
    peakToPeak: max - min,
    average: sum / values.length,
    rms: Math.sqrt(squares / values.length),
    final: values[values.length - 1] as number,
  };
}

/** Interpolated value at a cursor position on the sweep axis. */
export function cursorValue(sweep: number[], values: number[], at: number): number {
  if (sweep.length === 0) return 0;
  if (at <= (sweep[0] as number)) return values[0] ?? 0;
  for (let i = 1; i < sweep.length; i++) {
    if (at <= (sweep[i] as number)) {
      const span = (sweep[i] as number) - (sweep[i - 1] as number);
      const fraction = span === 0 ? 0 : (at - (sweep[i - 1] as number)) / span;
      return (values[i - 1] ?? 0) + fraction * ((values[i] ?? 0) - (values[i - 1] ?? 0));
    }
  }
  return values[values.length - 1] ?? 0;
}

/** Magnitude (dB) + phase (deg) series for an AC trace. */
export function acMagnitudePhase(trace: WaveformTrace): {
  magnitudeDb: number[];
  phaseDeg: number[];
} {
  const magnitudeDb: number[] = [];
  const phaseDeg: number[] = [];
  trace.values.forEach((real, index) => {
    const imag = trace.imaginary?.[index] ?? 0;
    magnitudeDb.push(20 * Math.log10(Math.max(Math.hypot(real, imag), 1e-15)));
    phaseDeg.push((Math.atan2(imag, real) * 180) / Math.PI);
  });
  return { magnitudeDb, phaseDeg };
}

/** Radix-2 FFT magnitude spectrum of a uniformly sampled trace. */
export function fftSpectrum(
  sweep: number[],
  values: number[],
): Array<{ frequency: number; magnitudeDb: number }> {
  const count = values.length;
  if (count < 4 || sweep.length < 2) return [];
  let size = 1;
  while (size * 2 <= count) size *= 2;
  const dt = ((sweep[sweep.length - 1] as number) - (sweep[0] as number)) / (count - 1);
  if (!(dt > 0)) return [];
  const mean = values.reduce((sum, value) => sum + value, 0) / count;
  const real = new Float64Array(size);
  const imag = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const window = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (size - 1)));
    real[i] = ((values[i] ?? 0) - mean) * window;
  }
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j] as number, real[i] as number];
      [imag[i], imag[j]] = [imag[j] as number, imag[i] as number];
    }
  }
  for (let length = 2; length <= size; length <<= 1) {
    const angle = (-2 * Math.PI) / length;
    const wr = Math.cos(angle);
    const wi = Math.sin(angle);
    for (let i = 0; i < size; i += length) {
      let cwr = 1;
      let cwi = 0;
      for (let k = 0; k < length / 2; k++) {
        const ur = real[i + k] as number;
        const ui = imag[i + k] as number;
        const vr =
          (real[i + k + length / 2] as number) * cwr - (imag[i + k + length / 2] as number) * cwi;
        const vi =
          (real[i + k + length / 2] as number) * cwi + (imag[i + k + length / 2] as number) * cwr;
        real[i + k] = ur + vr;
        imag[i + k] = ui + vi;
        real[i + k + length / 2] = ur - vr;
        imag[i + k + length / 2] = ui - vi;
        [cwr, cwi] = [cwr * wr - cwi * wi, cwr * wi + cwi * wr];
      }
    }
  }
  const spectrum: Array<{ frequency: number; magnitudeDb: number }> = [];
  for (let bin = 1; bin < size / 2; bin++) {
    const magnitude = (2 * Math.hypot(real[bin] as number, imag[bin] as number)) / (size * 0.5);
    spectrum.push({
      frequency: bin / (size * dt),
      magnitudeDb: 20 * Math.log10(Math.max(magnitude, 1e-15)),
    });
  }
  return spectrum;
}

export function waveformCsv(result: SimulationResult): string {
  const header = [result.sweep.name, ...result.traces.map((trace) => trace.name)].join(',');
  const rows = result.sweep.values.map((sweepValue, index) =>
    [sweepValue, ...result.traces.map((trace) => trace.values[index] ?? '')].join(','),
  );
  return `${header}\n${rows.join('\n')}\n`;
}

// ------------------------------------------------- sweep / Monte Carlo

export interface SweepPlan {
  /** reference → value string per run */
  runs: Array<Record<string, string>>;
  labels: string[];
}

export function parameterSweep(reference: string, values: string[]): SweepPlan {
  return {
    runs: values.map((value) => ({ [reference]: value })),
    labels: values.map((value) => `${reference}=${value}`),
  };
}

/** Deterministic PRNG so Monte Carlo runs are reproducible. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

export function monteCarloPlan(
  tolerances: Array<{
    reference: string;
    nominal: string;
    tolerancePercent: number;
    distribution?: 'gaussian' | 'uniform' | undefined;
  }>,
  runs: number,
  seed = 42,
): SweepPlan {
  const random = seededRandom(seed);
  const gaussian = () => {
    const u = Math.max(random(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
  };
  const plan: SweepPlan = { runs: [], labels: [] };
  for (let run = 0; run < runs; run++) {
    const values: Record<string, string> = {};
    for (const entry of tolerances) {
      const nominal = parseSpiceValue(entry.nominal) ?? 0;
      const spread = entry.tolerancePercent / 100;
      const factor =
        entry.distribution === 'uniform'
          ? 1 + (random() * 2 - 1) * spread
          : 1 + (gaussian() / 3) * spread;
      values[entry.reference] = formatSpiceValue(nominal * factor);
    }
    plan.runs.push(values);
    plan.labels.push(`MC ${run + 1}`);
  }
  return plan;
}

// ------------------------------------------------------------ diagnostics

export interface ConvergenceDiagnostic {
  problem: string;
  suggestion: string;
}

export function diagnoseNgspiceLog(log: string): ConvergenceDiagnostic[] {
  const diagnostics: ConvergenceDiagnostic[] = [];
  const lower = log.toLowerCase();
  if (lower.includes('gmin stepping failed') || lower.includes('source stepping failed')) {
    diagnostics.push({
      problem: 'DC operating point did not converge (gmin/source stepping failed)',
      suggestion:
        'Use the convergence options preset, add .nodeset estimates, or check for floating nodes',
    });
  }
  if (lower.includes('singular matrix') || lower.includes('check node')) {
    diagnostics.push({
      problem: 'Singular matrix — a node has no DC path to ground',
      suggestion:
        'Connect every net to ground through a component; add a 1 GΩ bleed resistor to floating nodes',
    });
  }
  if (lower.includes('timestep too small') || lower.includes('time step too small')) {
    diagnostics.push({
      problem: 'Transient timestep collapsed',
      suggestion:
        'Use method=gear (convergence preset), soften switch edges (pulse rise time), or relax abstol/vntol',
    });
  }
  if (
    lower.includes('no such') ||
    lower.includes('unknown parameter') ||
    lower.includes('error on line')
  ) {
    diagnostics.push({
      problem: 'Netlist error reported by ngspice',
      suggestion: 'Check the model assignment and value strings for the flagged device',
    });
  }
  if (lower.includes('iteration limit reached')) {
    diagnostics.push({
      problem: 'Iteration limit reached',
      suggestion: 'Raise itl1/itl4 via the convergence preset',
    });
  }
  return diagnostics;
}

// ------------------------------------------------------------ saved setup

export interface SimulationSetup {
  name: string;
  analysis: SimAnalysis;
  models: SimModelAssignment[];
  probes: SimProbe[];
  optionsPreset: OptionsPreset;
  directives: string[];
}

export function serializeSetup(setup: SimulationSetup): string {
  return JSON.stringify(setup, null, 2);
}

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
