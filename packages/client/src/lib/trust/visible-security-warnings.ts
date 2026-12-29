import type { SecurityWarning, WarningDismissal } from './security-warning-dismissal';

export function visibleSecurityWarnings(
  warnings: SecurityWarning[],
  dismissals: WarningDismissal[],
): SecurityWarning[] {
  const dismissed = new Set(dismissals.map((d) => d.warningId));
  return warnings.filter((w) => !dismissed.has(w.id));
}
