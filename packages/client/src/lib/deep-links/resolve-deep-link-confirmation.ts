import type { DeepLinkClass } from './classify-deep-link';

export type DeepLinkDecision = 'run' | 'confirm' | 'confirm-gated';

/**
 * Row 81 decision: read runs immediately; write confirms when
 * `general.deepLinkWriteConfirmation` is on (default) and runs when the
 * user turned it off; gated always confirms, setting or not.
 */
export function resolveDeepLinkConfirmation(
  actionClass: DeepLinkClass,
  confirmWrites: boolean,
): DeepLinkDecision {
  if (actionClass === 'gated') return 'confirm-gated';
  if (actionClass === 'read') return 'run';
  return confirmWrites ? 'confirm' : 'run';
}
