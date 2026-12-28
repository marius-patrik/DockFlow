/**
 * SPICE simulation engine (slice 14, parity §7): simulation models,
 * netlist generation from the schematic connectivity compiler, analysis
 * directives, ngspice ASCII raw parsing, waveform measurements + FFT,
 * parameter-sweep / Monte Carlo planning, and convergence diagnostics.
 * Pure logic — the server runner lives in `src/server/kicad-spice.ts`
 * and executes the approved ngspice binary (plan §7).
 */

/** Split into declaration parts under ./spice/ so no single file is a god-file. */
export {
  parseSpiceValue,
  formatSpiceValue,
  BUILTIN_SPICE_MODELS,
  searchSpiceModels,
  SIMULATION_SYMBOLS,
  OPTIONS_PRESETS,
  analysisDirective,
  parseDirective,
  spiceNode,
  validateSpiceText,
  buildSpiceNetlist,
} from './spice/part-01';
export type {
  SimModelEntry,
  SimAnalysis,
  OptionsPreset,
  SimModelAssignment,
  SimProbe,
  NetlistOptions,
  NetlistResult,
  WaveformTrace,
  SimulationResult,
} from './spice/part-01';
export {
  parseNgspiceRaw,
  operatingPointVoltages,
  measureTrace,
  cursorValue,
  acMagnitudePhase,
  fftSpectrum,
  waveformCsv,
  parameterSweep,
  seededRandom,
  monteCarloPlan,
  diagnoseNgspiceLog,
  serializeSetup,
  parseSetup,
} from './spice/part-02';
export type {
  TraceMeasurements,
  SweepPlan,
  ConvergenceDiagnostic,
  SimulationSetup,
} from './spice/part-02';
