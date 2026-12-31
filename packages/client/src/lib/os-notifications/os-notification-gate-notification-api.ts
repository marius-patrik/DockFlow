export function notificationApi(): typeof Notification | null {
  return typeof Notification === 'undefined' ? null : Notification;
}
