import type { Translate } from './pr-readiness';
import { enumLabel } from './pr-readiness-enum-label';

export function reviewDecisionLabel(t: Translate, value: string) {
  return enumLabel(t, 'decision', value, {
    APPROVED: 'Approved',
    CHANGES_REQUESTED: 'ChangesRequested',
    REVIEW_REQUIRED: 'ReviewRequired',
  });
}
