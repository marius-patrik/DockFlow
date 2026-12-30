import type { ConvergenceDiagnostic } from './simulation-types';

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
