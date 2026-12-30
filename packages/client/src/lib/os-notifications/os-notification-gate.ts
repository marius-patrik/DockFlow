import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { osNotificationPayload } from './os-notification-payload';
import {
  DEFAULT_OS_NOTIFICATION_PREFERENCES,
  type OsNotificationInput,
  type OsNotificationPreferences,
} from './os-notification-preferences';
import { shouldShowOsNotification } from './should-show-os-notification';

/**
 * Live registry for OS notifications (UX phase 25). `applySettings`
 * pushes resolved preferences in; the toast manager calls
 * `announceOsNotification` only for toasts that pass the phase-23
 * gate, so a banner can never announce a suppressed notification.
 * The in-app mirror is the notification-centre record every toast
 * already writes. Where the Notification API is absent (or
 * permission is denied) everything is a silent no-op.
 */
let current: OsNotificationPreferences = DEFAULT_OS_NOTIFICATION_PREFERENCES;
let permissionArmed = false;

function notificationApi(): typeof Notification | null {
  return typeof Notification === 'undefined' ? null : Notification;
}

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
  current = preferences;
  if (current.enabled) armPermissionRequest();
}

export function announceOsNotification(input: OsNotificationInput, date: Date = new Date()): void {
  const api = notificationApi();
  const show = shouldShowOsNotification(
    input,
    {
      permission: api ? api.permission : 'unsupported',
      visible: typeof document === 'undefined' ? true : document.visibilityState === 'visible',
      focused: typeof document === 'undefined' ? true : document.hasFocus(),
    },
    current,
    date,
  );
  if (!show || !api) return;
  const payload = osNotificationPayload(input);
  try {
    const banner = new api(payload.title, {
      body: payload.body,
      tag: payload.tag,
      silent: payload.silent,
    });
    banner.onclick = () => {
      window.focus();
      banner.close();
    };
  } catch {
    // Some webviews expose the constructor but refuse to show
    // (no service worker, embedded frame). The toast + bell
    // history already carry the event; stay silent.
  }
}
