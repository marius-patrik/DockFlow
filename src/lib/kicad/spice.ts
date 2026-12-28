/**
 * SPICE simulation engine (slice 14, parity §7): simulation models,
 * netlist generation from the schematic connectivity compiler, analysis
 * directives, ngspice ASCII raw parsing, waveform measurements + FFT,
 * parameter-sweep / Monte Carlo planning, and convergence diagnostics.
 * Pure logic — the server runner lives in `src/server/kicad-spice.ts`
 * and executes the approved ngspice binary (plan §7).
 */

export type {
  NetlistOptions,
  NetlistResult,
  OptionsPreset,
  SimAnalysis,
  SimModelAssignment,
  SimModelEntry,
  SimProbe,
  SimulationResult,
  WaveformTrace,
} from './spice/part-01';
/** Split into declaration parts under ./spice/ so no single file is a god-file. */
export {
  analysisDirective,
  BUILTIN_SPICE_MODELS,
  buildSpiceNetlist,
  formatSpiceValue,
  OPTIONS_PRESETS,
  parseDirective,
  parseSpiceValue,
  SIMULATION_SYMBOLS,
  searchSpiceModels,
  spiceNode,
  validateSpiceText,
} from './spice/part-01';
export type {
  ConvergenceDiagnostic,
  SimulationSetup,
  SweepPlan,
  TraceMeasurements,
} from './spice/part-02';
export {
  acMagnitudePhase,
  cursorValue,
  diagnoseNgspiceLog,
  fftSpectrum,
  measureTrace,
  monteCarloPlan,
  operatingPointVoltages,
  parameterSweep,
  parseNgspiceRaw,
  parseSetup,
  seededRandom,
  serializeSetup,
  waveformCsv,
} from './spice/part-02';
