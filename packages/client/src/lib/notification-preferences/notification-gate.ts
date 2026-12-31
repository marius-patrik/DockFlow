import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationPreferences,
} from './notification-preferences';

/**
 * Live registry for the toast gate (UX phase 23). `applySettings` —
 * the single settings entry point — pushes resolved preferences in;
 * the toast manager in `ui/toast.tsx` consults them per toast. This
 * module imports nothing from settings or the UI, so neither side
 * cycles. Before settings load, stock defaults apply (all show).
 */
export const notificationGateState: { current: NotificationPreferences } = {
  current: DEFAULT_NOTIFICATION_PREFERENCES,
};
