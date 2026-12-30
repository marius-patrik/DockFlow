import { assemblyHarness } from './assembly-harness';
import { camHarness } from './cam-harness';
import { drawingHarness } from './drawing-harness';
import { sheetMetalHarness } from './sheet-metal-harness';
import { simulationHarness } from './simulation-harness';
import { sketchSolverHarness } from './sketch-solver-harness';
import type { CadHarnessId, CadVerificationCheck } from './verification-fixtures';

/** All kernel-free harnesses, in catalogue order. */
export function runPureVerification(harnesses?: CadHarnessId[]): CadVerificationCheck[] {
  const wanted = (id: CadHarnessId) => !harnesses || harnesses.includes(id);
  const checks: CadVerificationCheck[] = [];
  if (wanted('assembly')) checks.push(...assemblyHarness());
  if (wanted('sheet-metal')) checks.push(...sheetMetalHarness());
  if (wanted('simulation')) checks.push(...simulationHarness());
  if (wanted('cam')) checks.push(...camHarness());
  if (wanted('drawing')) checks.push(...drawingHarness());
  if (wanted('sketch-solver')) checks.push(...sketchSolverHarness());
  return checks;
}
