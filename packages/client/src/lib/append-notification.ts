import { NOTIFICATION_CAP, type NotificationRecord } from './notifications';

/** Prepend one record, trimming to the cap. Pure; input never mutated. */
export function appendNotification(
  list: readonly NotificationRecord[],
  record: NotificationRecord,
  cap = NOTIFICATION_CAP,
): NotificationRecord[] {
  const next = [record, ...list];
  // The cap trims history, never pending decisions.
  const decisions = next.filter((entry) => entry.decision);
  const history = next.filter((entry) => !entry.decision).slice(0, Math.max(0, cap));
  const kept = new Set([...decisions, ...history]);
  return next.filter((entry) => kept.has(entry));
}
