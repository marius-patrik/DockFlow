import type { BlenderPerformance } from './scene-types';

export function undoReadout(state: BlenderPerformance) {
  const price = (step: BlenderPerformance['undo']['steps'][number]) =>
    state.undo.deltaUndo ? step.deltaBytes : step.snapshotBytes;
  const usedBytes = state.undo.steps.reduce((sum, s) => sum + price(s), 0);
  const snapshotBytes = state.undo.steps.reduce((sum, s) => sum + s.snapshotBytes, 0);
  return {
    stepLimit: state.undo.stepLimit,
    memoryBudgetMb: state.undo.memoryBudgetMb,
    deltaUndo: state.undo.deltaUndo,
    steps: state.undo.steps.length,
    usedBytes,
    usedMb: Math.round((usedBytes / 1_048_576) * 100) / 100,
    snapshotBytes,
    savedBytes: snapshotBytes - usedBytes,
    withinBudget: usedBytes <= state.undo.memoryBudgetMb * 1_048_576,
  };
}
