import type { Translate } from './pr-readiness';
import { enumLabel } from './pr-readiness-enum-label';

export function checkStateLabel(t: Translate, value: string) {
  return enumLabel(t, 'state', value, {
    success: 'Success',
    failure: 'Failure',
    cancelled: 'Cancelled',
    skipped: 'Skipped',
    timed_out: 'TimedOut',
    action_required: 'ActionRequired',
    neutral: 'Neutral',
    stale: 'Stale',
    startup_failure: 'StartupFailure',
    queued: 'Queued',
    in_progress: 'InProgress',
    completed: 'Completed',
    waiting: 'Waiting',
    pending: 'Pending',
    requested: 'Requested',
  });
}
