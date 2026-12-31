import { notificationGateState } from './notification-gate';
import { shouldShowNotification } from './should-show-notification';

export function notificationAllowed(type: string | undefined, date: Date = new Date()): boolean {
  return shouldShowNotification(type, notificationGateState.current, date);
}
