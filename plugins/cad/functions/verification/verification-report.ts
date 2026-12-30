import type { CadVerificationCheck, CadVerificationReport } from './verification-fixtures';

export function verificationReport(
  checks: CadVerificationCheck[],
  kernelAvailable: boolean,
): CadVerificationReport {
  const passed = checks.filter((check) => check.pass).length;
  return {
    checks,
    summary: {
      total: checks.length,
      passed,
      failed: checks.length - passed,
      kernelAvailable,
      ranAt: new Date().toISOString(),
    },
  };
}
