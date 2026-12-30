import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { current, setCurrent } from './os-notification-gate';
import { notificationApi } from './os-notification-gate-notification-api';
import type { OsNotificationPreferences } from './os-notification-preferences';

let permissionArmed = false;

/**
 * Browsers require a user gesture before the permission prompt.
 * When the user opts in with permission still undecided, ask on
 * their next click/keypress — once, never in a loop. A denial is
 * final until they change it in browser/OS settings.
 */
function armPermissionRequest(): void {
  if (permissionArmed || typeof window === 'undefined') return;
  const api = notificationApi();
  if (!api || api.permission !== 'default') return;
  permissionArmed = true;
  const ask = () => {
    window.removeEventListener('pointerdown', ask);
    window.removeEventListener('keydown', ask);
    permissionArmed = false;
    if (current.enabled && api.permission === 'default') {
      void api
        .requestPermission()
        .catch((error: unknown) =>
          ignoreCaughtError(
            'request notification permission',
            error,
            'a refused permission prompt leaves notifications off until browser settings change',
          ),
        );
    }
  };
  window.addEventListener('pointerdown', ask);
  window.addEventListener('keydown', ask);
}

export function setOsNotificationPreferences(preferences: OsNotificationPreferences): void {
  setCurrent(preferences);
  if (current.enabled) armPermissionRequest();
}
