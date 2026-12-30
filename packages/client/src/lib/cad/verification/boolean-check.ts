import type { CadHarnessId, CadVerificationCheck } from './verification-fixtures';

export function booleanCheck(input: {
  id: string;
  harness: CadHarnessId;
  label: string;
  pass: boolean;
  expected: string;
  actual: string;
  detail: string;
}): CadVerificationCheck {
  return { ...input, tolerance: 'exact' };
}
