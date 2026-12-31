import { decisionHandlers, notificationsState } from './notifications';
import { emit } from './notifications-emit';

/** A decision was taken (action ran): its inbox entry leaves. */
export function resolveNotification(toastId: string): void {
  decisionHandlers.delete(toastId);
  if (!notificationsState.records.some((entry) => entry.toastId === toastId && entry.decision))
    return;
  notificationsState.records = notificationsState.records.filter(
    (entry) => !(entry.toastId === toastId && entry.decision),
  );
  emit();
}
