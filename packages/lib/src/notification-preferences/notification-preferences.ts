/**
 * Notification preference types and stock defaults (UX phase 23,
 * .agents/requirements/ux-phase23.md). Categories are the toast types every
 * call site already speaks; defaults reproduce stock behaviour
 * (everything shows, no quiet hours).
 */

export type NotificationCategory = 'success' | 'info' | 'warning' | 'error';

export interface NotificationPreferences {
  success: boolean;
  info: boolean;
  warning: boolean;
  error: boolean;
  quietHours: boolean;
  /** Local hour 0-23 the quiet window starts. */
  quietHoursStart: number;
  /** Local hour 0-23 the quiet window ends (exclusive). */
  quietHoursEnd: number;
  /** Agent/background completion + permission toasts when away (UX §13). */
  backgroundTasks: boolean;
  /** Terminal commands shorter than this stay silent; 0 = every run. */
  backgroundTaskMinSeconds: number;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  success: true,
  info: true,
  warning: true,
  error: true,
  quietHours: false,
  quietHoursStart: 22,
  quietHoursEnd: 7,
  backgroundTasks: true,
  backgroundTaskMinSeconds: 10,
};
