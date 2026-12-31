import { notificationGateState } from './notification-gate';

/** Live background-task notification settings (UX §13). */
export function backgroundNotificationSettings(): { enabled: boolean; minDurationMs: number } {
  return {
    enabled: notificationGateState.current.backgroundTasks,
    minDurationMs: notificationGateState.current.backgroundTaskMinSeconds * 1000,
  };
}
