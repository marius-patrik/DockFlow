/**
 * SPICE simulation engine (slice 14, parity §7): simulation models,
 * netlist generation from the schematic connectivity compiler, analysis
 * directives, ngspice ASCII raw parsing, waveform measurements + FFT,
 * parameter-sweep / Monte Carlo planning, and convergence diagnostics.
 * Pure logic — the server runner lives in `packages/server/src/kicad-spice.ts`
 * and executes the approved ngspice binary (plan §7).
 */

export { acMagnitudePhase } from './spice/ac-magnitude-phase';
/** Split into declaration parts under ./spice/ so no single file is a god-file. */
export { analysisDirective } from './spice/analysis-directive';
export { buildSpiceNetlist } from './spice/build-spice-netlist';
export { cursorValue } from './spice/cursor-value';
export { diagnoseNgspiceLog } from './spice/diagnose-ngspice-log';
export { fftSpectrum } from './spice/fft-spectrum';
export { formatSpiceValue } from './spice/format-spice-value';
export { measureTrace } from './spice/measure-trace';
export { monteCarloPlan } from './spice/monte-carlo-plan';
export { operatingPointVoltages } from './spice/operating-point-voltages';
export { parameterSweep } from './spice/parameter-sweep';
export { parseDirective } from './spice/parse-directive';
export { parseNgspiceRaw } from './spice/parse-ngspice-raw';
export { parseSetup } from './spice/parse-setup';
export { parseSpiceValue } from './spice/parse-spice-value';
export { searchSpiceModels } from './spice/search-spice-models';
export { serializeSetup } from './spice/serialize-setup';
export type { SimulationSetup } from './spice/simulation-types';
export type {
  OptionsPreset,
  SimAnalysis,
  SimModelAssignment,
  SimulationResult,
} from './spice/spice-types';
export { BUILTIN_SPICE_MODELS, SIMULATION_SYMBOLS } from './spice/spice-types';
export { validateSpiceText } from './spice/validate-spice-text';
export { waveformCsv } from './spice/waveform-csv';
