import { appendNotification } from './append-notification';
import { NOTIFICATION_CAP, type NotificationRecord } from './notifications';

/**
 * Insert or replace by toast id (UX phase 26): a toast that updates
 * (promise loading → success, suppressed → revived) keeps one record
 * showing its latest outcome. A changed record moves to the front
 * and is unread again; an identical re-record changes nothing, so
 * the badge never counts the same event twice. Pure.
 */
export function upsertNotification(
  list: readonly NotificationRecord[],
  record: NotificationRecord,
  cap = NOTIFICATION_CAP,
): NotificationRecord[] {
  if (record.toastId) {
    const existing = list.find((entry) => entry.toastId === record.toastId);
    if (existing) {
      if (
        existing.title === record.title &&
        existing.description === record.description &&
        existing.type === record.type &&
        existing.panelId === record.panelId &&
        existing.decision === record.decision &&
        existing.actionLabel === record.actionLabel
      ) {
        return list as NotificationRecord[];
      }
      const rest = list.filter((entry) => entry.toastId !== record.toastId);
      return appendNotification(rest, { ...record, id: existing.id }, cap);
    }
  }
  return appendNotification(list, record, cap);
}
