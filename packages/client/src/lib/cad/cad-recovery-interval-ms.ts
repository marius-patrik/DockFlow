import type { CadPreferences } from '../cad-types';

/**
 * Crash-recovery snapshot interval from preferences: stock 300 s
 * matches the document-meta default (5 min); 0 disables the
 * preference interval and the caller falls back to document meta.
 */
export function cadRecoveryIntervalMs(prefs: CadPreferences): number | null {
  return prefs.autosaveIntervalSec > 0 ? prefs.autosaveIntervalSec * 1000 : null;
}
