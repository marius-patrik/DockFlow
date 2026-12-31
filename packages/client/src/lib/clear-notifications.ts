import { notificationsState } from './notifications';
import { emit } from './notifications-emit';

export function clearNotifications(): void {
  // Clear-all clears history; pending decisions stay owed.
  const kept = notificationsState.records.filter((entry) => entry.decision);
  if (kept.length === notificationsState.records.length) return;
  notificationsState.records = kept;
  emit();
}
