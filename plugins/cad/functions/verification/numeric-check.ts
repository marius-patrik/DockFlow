import { round } from './round';
import type { CadHarnessId, CadVerificationCheck } from './verification-fixtures';

export function numericCheck(input: {
  id: string;
  harness: CadHarnessId;
  label: string;
  expected: number;
  actual: number;
  /** Relative tolerance (fraction of expected). */
  relTol: number;
  detail: string;
}): CadVerificationCheck {
  const pass =
    Number.isFinite(input.actual) &&
    Math.abs(input.actual - input.expected) <= Math.abs(input.expected) * input.relTol + 1e-9;
  return {
    id: input.id,
    harness: input.harness,
    label: input.label,
    pass,
    expected: round(input.expected),
    actual: round(input.actual),
    tolerance: `±${input.relTol * 100}% relative`,
    detail: input.detail,
  };
}
