/**
 * OS notification preference types and stock defaults (UX phase 25,
 * .agents/requirements/ux-phase25.md). Defaults reproduce stock behaviour:
 * no OS banner ever, and if the user opts in, only while away.
 */

export interface OsNotificationPreferences {
  /** Master opt-in; off by default. */
  enabled: boolean;
  /** Only banner while the window is hidden or unfocused. */
  onlyWhenAway: boolean;
  /** Phase-23 quiet window, carried so banners honour it too. */
  quietHours: boolean;
  quietHoursStart: number;
  quietHoursEnd: number;
}

export const DEFAULT_OS_NOTIFICATION_PREFERENCES: OsNotificationPreferences = {
  enabled: false,
  onlyWhenAway: true,
  quietHours: false,
  quietHoursStart: 22,
  quietHoursEnd: 7,
};

/** What the toast manager hands the OS gate for one toast. */
export interface OsNotificationInput {
  id?: string | undefined;
  type?: string | undefined;
  title?: unknown;
  description?: unknown | undefined;
}

/** Window state at decision time; injected so the decision is pure. */
export interface OsNotificationWindowState {
  /** Notification permission: 'granted' | 'denied' | 'default' | 'unsupported'. */
  permission: string;
  visible: boolean;
  focused: boolean;
}
