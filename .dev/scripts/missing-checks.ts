import { REQUIRED_CHECKS } from './branch-protection';

export function missingChecks(
  contexts: readonly string[],
  required: readonly string[] = REQUIRED_CHECKS,
): string[] {
  return required.filter((check) => !contexts.includes(check));
}
