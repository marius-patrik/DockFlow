import type { Translate } from './pr-readiness';
import { enumLabel } from './pr-readiness-enum-label';

export function annotationLevelLabel(t: Translate, value: string) {
  return enumLabel(t, 'level', value, {
    notice: 'Notice',
    warning: 'Warning',
    failure: 'Failure',
  });
}
