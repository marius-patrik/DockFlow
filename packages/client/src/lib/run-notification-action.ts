import { decisionHandlers, notificationsState } from './notifications';
import { resolveNotification } from './resolve-notification';

/** Run a decision entry's action from the inbox; resolves it. */
export function runNotificationAction(id: number): boolean {
  const entry = notificationsState.records.find(
    (candidate) => candidate.id === id && candidate.decision,
  );
  if (!entry?.toastId) return false;
  const handler = decisionHandlers.get(entry.toastId);
  if (!handler) return false;
  resolveNotification(entry.toastId);
  handler();
  return true;
}
