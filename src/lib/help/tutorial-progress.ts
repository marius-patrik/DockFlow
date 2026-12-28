import type { PanelTutorial, TutorialProgress } from './panel-tutorials';

/** Completion summary for one tutorial against stored progress. */
export function tutorialProgress(
  tutorial: PanelTutorial,
  progress: TutorialProgress,
): { done: number; total: number; complete: boolean; nextStepId: string | null } {
  const doneIds = new Set(progress[tutorial.panelId] ?? []);
  const done = tutorial.stepIds.filter((stepId) => doneIds.has(stepId)).length;
  return {
    done,
    total: tutorial.stepIds.length,
    complete: done === tutorial.stepIds.length,
    nextStepId: tutorial.stepIds.find((stepId) => !doneIds.has(stepId)) ?? null,
  };
}
