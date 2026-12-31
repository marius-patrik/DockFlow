import type {
  MultiStepFlowProgress,
  MultiStepFlowStep,
} from '@dockflow/lib/multi-step-flow/multi-step-flow-types';

/**
 * Progress for a multi-step flow (UX §18): where the person is,
 * which steps are done/current/upcoming, and whether Back exists.
 * An unknown current id reads as the first step, so a stale saved
 * step never renders a flow with no current position.
 */
export function flowProgress(steps: MultiStepFlowStep[], currentId: string): MultiStepFlowProgress {
  const total = steps.length;
  const found = steps.findIndex((step) => step.id === currentId);
  const index = found >= 0 ? found : 0;
  return {
    current: total === 0 ? 0 : index + 1,
    total,
    percent: total === 0 ? 0 : Math.round(((index + 1) / total) * 100),
    canGoBack: index > 0,
    isLast: total > 0 && index === total - 1,
    states: steps.map((step, stepIndex) => ({
      id: step.id,
      label: step.label,
      state: stepIndex < index ? 'done' : stepIndex === index ? 'current' : 'upcoming',
    })),
  };
}
