import { decisionHandlers, type NotificationInput, notificationsState } from './notifications';
import { emit } from './notifications-emit';
import { upsertNotification } from './upsert-notification';

let nextId = 1;

export function recordNotification(input: NotificationInput): void {
  // In-progress work is not a notification; the outcome records when
  // the toast updates out of loading (UX phase 26).
  if (input.type === 'loading') return;
  const title = input.title.trim();
  if (!title) return;
  const before = notificationsState.records;
  notificationsState.records = upsertNotification(notificationsState.records, {
    id: nextId,
    ...(input.toastId ? { toastId: input.toastId } : {}),
    title,
    ...(input.description ? { description: input.description } : {}),
    ...(input.type ? { type: input.type } : {}),
    ...(input.panelId ? { panelId: input.panelId } : {}),
    ...(input.decision ? { decision: true } : {}),
    ...(input.action?.label ? { actionLabel: input.action.label } : {}),
    at: Date.now(),
    read: false,
  });
  if (input.toastId) {
    if (input.decision && input.action) decisionHandlers.set(input.toastId, input.action.onClick);
    else decisionHandlers.delete(input.toastId);
  }
  if (notificationsState.records === before) return;
  // Only consume an id when a genuinely new record was inserted.
  if (before.length === 0 || notificationsState.records[0]?.id === nextId) nextId++;
  emit();
}
