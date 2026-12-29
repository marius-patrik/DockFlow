/**
 * Surface a caught error that the caller recovered from (PLAN row 65:
 * silent-catch triage). Recovery stays local — a fallback value, a
 * skipped mirror write — but the failure is visible in the console
 * with the caller's context instead of vanishing into an empty catch,
 * so a recurring failure is diagnosable from a user report.
 *
 * Use `ignoreCaughtError` instead when the failure is an expected,
 * handled outcome (a denied fullscreen request, an aborted fetch).
 */
export function reportCaughtError(context: string, error: unknown): void {
  console.warn(`[dockflow] ${context}`, error);
}
