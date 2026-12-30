import type { ActionDef, VectorDocument } from './model';
import { runActionStep } from './run-action-step';

/** Play an action (all steps, or one step); stops halt playback. */
export function playAction(
  doc: VectorDocument,
  action: ActionDef,
  selection: string[] = [],
  stepIndex?: number,
): { document: VectorDocument; selection: string[]; log: string[]; stopped?: string } {
  const steps =
    stepIndex === undefined ? action.steps : action.steps.slice(stepIndex, stepIndex + 1);
  let current = doc;
  let currentSelection = selection;
  const log: string[] = [];
  for (const step of steps) {
    const result = runActionStep(current, step, currentSelection);
    current = result.document;
    currentSelection = result.selection;
    log.push(result.log);
    if (result.stopped)
      return { document: current, selection: currentSelection, log, stopped: result.stopped };
  }
  return { document: current, selection: currentSelection, log };
}
