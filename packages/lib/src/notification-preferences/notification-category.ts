import type { NotificationCategory } from './notification-preferences';

/**
 * Map a toast type to its preference category. Untyped toasts are the
 * plain confirmation style and `loading` is progress, so both count
 * as info; unknown types do too rather than escaping preferences.
 */
export function notificationCategory(type: string | undefined): NotificationCategory {
  if (type === 'success' || type === 'warning' || type === 'error') return type;
  return 'info';
}
