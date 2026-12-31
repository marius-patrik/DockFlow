import type { MultiStepFlowStep } from '@dockflow/lib/multi-step-flow/multi-step-flow-types';

/**
 * The step Back returns to (UX §18): the previous step in flow
 * order, or null on the first step. Callers keep entered values in
 * their own state, so going back loses nothing.
 */
export function previousStepId(steps: MultiStepFlowStep[], currentId: string): string | null {
  const index = steps.findIndex((step) => step.id === currentId);
  if (index <= 0) return null;
  return steps[index - 1]?.id ?? null;
}
