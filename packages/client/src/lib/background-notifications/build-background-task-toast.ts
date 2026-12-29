import type { BackgroundTaskNotification } from './resolve-background-task-notifications';

/**
 * Toast options for one background task completion (UX §13): the
 * `data: { panelId }` deep link is what makes the bell record open
 * the panel that finished, and the action does the same from the
 * toast itself. Pure — the caller supplies localised copy and the
 * open handler, so every background surface shares one shape.
 */
export function buildBackgroundTaskToast(input: {
  notification: BackgroundTaskNotification;
  doneTitle: string;
  failedTitle: string;
  openLabel: string;
  onOpen: () => void;
}) {
  const { notification } = input;
  return {
    type: notification.type,
    ...(notification.timeoutMs !== undefined ? { timeout: notification.timeoutMs } : {}),
    title: notification.outcome === 'failed' ? input.failedTitle : input.doneTitle,
    description: notification.detail
      ? `${notification.label} — ${notification.detail}`
      : notification.label,
    data: { panelId: notification.panelId },
    actionProps: { children: input.openLabel, onClick: input.onOpen },
  };
}
