/**
 * Deliberately ignore a caught error (PLAN row 65: silent-catch
 * triage). The required `reason` is the triage record: it states why
 * this failure is an expected, handled outcome rather than a defect,
 * at the call site, in reviewable form — replacing the empty catch
 * and the reason-free `.catch(() => undefined)`.
 *
 * Use `reportCaughtError` instead when the failure could indicate a
 * defect or lost data and should stay visible.
 */
export function ignoreCaughtError(context: string, error: unknown, reason: string): void {
  // Intentionally no logging: `context` + `reason` at the call site
  // are the record. The parameters are part of the contract so a
  // future diagnostics sink can collect them without call-site edits.
  void context;
  void error;
  void reason;
}
