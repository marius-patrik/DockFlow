import type { Translate } from './pr-readiness';
import { enumLabel } from './pr-readiness-enum-label';

export function mergeQueueStateLabel(t: Translate, value: string) {
  return enumLabel(t, 'queue', value, {
    AWAITING_CHECKS: 'AwaitingChecks',
    LOCKED: 'Locked',
    MERGEABLE: 'Mergeable',
    QUEUED: 'Queued',
    UNMERGEABLE: 'Unmergeable',
  });
}
