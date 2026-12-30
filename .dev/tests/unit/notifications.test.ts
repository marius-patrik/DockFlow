import { describe, expect, test } from 'bun:test';
import { appendNotification } from '@/lib/append-notification';
import { clearNotifications } from '@/lib/clear-notifications';
import { getNotifications } from '@/lib/get-notifications';
import { markAllNotificationsRead } from '@/lib/mark-all-notifications-read';
import { markNotificationsRead } from '@/lib/mark-notifications-read';
import type { NotificationRecord } from '@/lib/notifications';
import { recordNotification } from '@/lib/record-notification';
import { unreadNotificationCount } from '@/lib/unread-notification-count';
import { upsertNotification } from '@/lib/upsert-notification';

function record(partial: Partial<NotificationRecord>): NotificationRecord {
  return { id: 1, title: 'Saved', at: 1000, read: false, ...partial };
}

describe('notification centre records (UX phase 26)', () => {
  test('append prepends and trims to the cap without mutating', () => {
    const list = [record({ id: 1 }), record({ id: 2 })];
    const next = appendNotification(list, record({ id: 3 }), 2);
    expect(next.map((entry) => entry.id)).toEqual([3, 1]);
    expect(list.map((entry) => entry.id)).toEqual([1, 2]);
  });

  test('upsert by toast id replaces, moves to front and re-unreads', () => {
    const list = [
      record({ id: 2, toastId: 'b', title: 'Other' }),
      record({ id: 1, toastId: 'a', title: 'Saving', type: 'info', read: true }),
    ];
    const next = upsertNotification(
      list,
      record({ id: 99, toastId: 'a', title: 'Saved', type: 'success', at: 2000 }),
    );
    expect(next).toHaveLength(2);
    expect(next[0]).toMatchObject({ id: 1, title: 'Saved', type: 'success', read: false });
    expect(unreadNotificationCount(next)).toBe(2);
  });

  test('identical re-record is a no-op and keeps read state', () => {
    const list = [record({ toastId: 'a', type: 'success', read: true })];
    const next = upsertNotification(list, record({ id: 7, toastId: 'a', type: 'success' }));
    expect(next).toBe(list);
    expect(unreadNotificationCount(next)).toBe(0);
  });

  test('distinct toast ids and id-less records coexist', () => {
    let list = upsertNotification([], record({ id: 1, toastId: 'a' }));
    list = upsertNotification(list, record({ id: 2, toastId: 'b' }));
    list = upsertNotification(list, record({ id: 3 }));
    expect(list.map((entry) => entry.id)).toEqual([3, 2, 1]);
  });

  test('mark-all-read and unread count agree', () => {
    const list = [record({ id: 1 }), record({ id: 2, read: true })];
    expect(unreadNotificationCount(list)).toBe(1);
    expect(unreadNotificationCount(markAllNotificationsRead(list))).toBe(0);
  });

  test('store: loading never records, its outcome records once', () => {
    clearNotifications();
    recordNotification({ toastId: 'job', title: 'Importing…', type: 'loading' });
    expect(getNotifications()).toHaveLength(0);
    recordNotification({ toastId: 'job', title: 'Imported', type: 'success' });
    recordNotification({ toastId: 'job', title: 'Imported', type: 'success' });
    expect(getNotifications()).toHaveLength(1);
    expect(unreadNotificationCount(getNotifications())).toBe(1);
    markNotificationsRead();
    expect(unreadNotificationCount(getNotifications())).toBe(0);
    // A later outcome for the same toast re-unreads the one record.
    recordNotification({ toastId: 'job', title: 'Import failed', type: 'error' });
    expect(getNotifications()).toHaveLength(1);
    expect(unreadNotificationCount(getNotifications())).toBe(1);
    clearNotifications();
    expect(getNotifications()).toHaveLength(0);
  });
});
