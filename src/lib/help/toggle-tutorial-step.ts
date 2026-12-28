import { PANEL_TUTORIALS, type TutorialProgress } from './panel-tutorials';

/**
 * Toggle one step's completion, returned in canonical step order.
 * Unknown panels/steps leave progress unchanged, so stale stored
 * state can never invent a tutorial.
 */
export function toggleTutorialStep(
  progress: TutorialProgress,
  panelId: string,
  stepId: string,
): TutorialProgress {
  const tutorial = PANEL_TUTORIALS.find((entry) => entry.panelId === panelId);
  if (!tutorial || !tutorial.stepIds.includes(stepId)) return progress;
  const done = new Set(progress[panelId] ?? []);
  if (done.has(stepId)) done.delete(stepId);
  else done.add(stepId);
  return { ...progress, [panelId]: tutorial.stepIds.filter((id) => done.has(id)) };
}
