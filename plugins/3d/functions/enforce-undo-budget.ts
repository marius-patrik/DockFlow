import type { BlenderPerformance } from './scene-types';

/** Evict oldest undo steps until step limit + memory budget hold. */
export function enforceUndoBudget(state: BlenderPerformance): number {
  let evicted = 0;
  const price = (step: BlenderPerformance['undo']['steps'][number]) =>
    state.undo.deltaUndo ? step.deltaBytes : step.snapshotBytes;
  while (
    state.undo.steps.length > state.undo.stepLimit ||
    state.undo.steps.reduce((sum, s) => sum + price(s), 0) > state.undo.memoryBudgetMb * 1_048_576
  ) {
    if (!state.undo.steps.length) break;
    state.undo.steps.shift();
    evicted += 1;
  }
  return evicted;
}
