import { describe, expect, test } from 'bun:test';
import { appendNotification } from '../../../packages/client/src/lib/append-notification';
import { isStatusItemVisible } from '../../../packages/client/src/lib/is-status-item-visible';
import { markAllNotificationsRead } from '../../../packages/client/src/lib/mark-all-notifications-read';
import type { NotificationRecord } from '../../../packages/client/src/lib/notifications';
import { parseHiddenStatusItems } from '../../../packages/client/src/lib/parse-hidden-status-items';
import { toggleHiddenStatusItem } from '../../../packages/client/src/lib/toggle-hidden-status-item';
import { unreadNotificationCount } from '../../../packages/client/src/lib/unread-notification-count';
import { visibleStatusItems } from '../../../packages/client/src/lib/visible-status-items';

describe('status item visibility', () => {
  test('parse keeps unique bounded string ids, junk reads empty', () => {
    expect(parseHiddenStatusItems(['git-status', 'git-status', 3, '', 'editor.cursor'])).toEqual([
      'git-status',
      'editor.cursor',
    ]);
    expect(parseHiddenStatusItems(null)).toEqual([]);
    expect(parseHiddenStatusItems('git-status')).toEqual([]);
    expect(parseHiddenStatusItems(['x'.repeat(129)])).toEqual([]);
  });

  test('toggle adds and removes without mutating the input', () => {
    const hidden = ['git-status'];
    expect(toggleHiddenStatusItem(hidden, 'editor.cursor')).toEqual([
      'git-status',
      'editor.cursor',
    ]);
    expect(toggleHiddenStatusItem(hidden, 'git-status')).toEqual([]);
    expect(hidden).toEqual(['git-status']);
    expect(isStatusItemVisible(hidden, 'git-status')).toBe(false);
    expect(isStatusItemVisible(hidden, 'problems-status')).toBe(true);
  });

  test('visible filter preserves order', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(visibleStatusItems(items, ['b'])).toEqual([{ id: 'a' }, { id: 'c' }]);
  });
});

describe('notification history', () => {
  const record = (id: number, read = false): NotificationRecord => ({
    id,
    title: `n${id}`,
    at: id,
    read,
  });

  test('append prepends and caps, input untouched', () => {
    const list = [record(1)];
    const next = appendNotification(list, record(2), 2);
    expect(next.map((entry) => entry.id)).toEqual([2, 1]);
    expect(appendNotification(next, record(3), 2).map((entry) => entry.id)).toEqual([3, 2]);
    expect(list).toEqual([record(1)]);
  });

  test('unread count and mark-all-read', () => {
    const list = [record(1), record(2, true), record(3)];
    expect(unreadNotificationCount(list)).toBe(2);
    const read = markAllNotificationsRead(list);
    expect(unreadNotificationCount(read)).toBe(0);
    expect(read[1]).toBe(list[1]);
  });
});
