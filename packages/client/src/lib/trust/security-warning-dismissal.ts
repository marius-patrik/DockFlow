/** Security warnings (§21): specific, actionable, dismissal remembered with reason. */
export interface SecurityWarning {
  id: string;
  titleKey: string;
  actionKey: string;
}

export interface WarningDismissal {
  warningId: string;
  reason: string;
  dismissedAt: string;
}

export function dismissSecurityWarning(
  warning: SecurityWarning,
  reason: string,
  now: Date,
): WarningDismissal {
  const trimmed = reason.trim();
  if (!trimmed) throw new Error('Dismissing a security warning needs a reason.');
  return { warningId: warning.id, reason: trimmed, dismissedAt: now.toISOString() };
}
