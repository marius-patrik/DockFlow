import { current } from './os-notification-gate';
import { notificationApi } from './os-notification-gate-notification-api';
import { osNotificationPayload } from './os-notification-payload';
import type { OsNotificationInput } from './os-notification-preferences';
import { shouldShowOsNotification } from './should-show-os-notification';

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
