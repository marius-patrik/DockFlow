import type { Translate } from './pr-readiness';
import { enumLabel } from './pr-readiness-enum-label';

export function mergeMethodLabel(t: Translate, value: string) {
  return enumLabel(t, 'method', value, { MERGE: 'Merge', SQUASH: 'Squash', REBASE: 'Rebase' });
}
