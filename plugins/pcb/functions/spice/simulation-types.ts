import type { OptionsPreset, SimAnalysis, SimModelAssignment, SimProbe } from './spice-types';

export interface TraceMeasurements {
  min: number;
  max: number;
  peakToPeak: number;
  average: number;
  rms: number;
  final: number;
}

export interface SweepPlan {
  /** reference → value string per run */
  runs: Array<Record<string, string>>;
  labels: string[];
}

export interface ConvergenceDiagnostic {
  problem: string;
  suggestion: string;
}

export interface SimulationSetup {
  name: string;
  analysis: SimAnalysis;
  models: SimModelAssignment[];
  probes: SimProbe[];
  optionsPreset: OptionsPreset;
  directives: string[];
}
