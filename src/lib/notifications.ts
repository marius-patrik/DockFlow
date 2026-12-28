import { useSyncExternalStore } from 'react';

/**
 * Notification centre history (VS Code parity slice 6 remainder, general
 * customisation): every toast the app raises is recorded here so the
 * status-bar bell can show what was missed — including toasts suppressed
 * by do-not-disturb or zen silent notifications, which never render.
 * Session-scoped (like VS Code's centre), capped, newest first.
 */

export interface NotificationRecord {
  id: number;
  /** Toast this record mirrors; updates to it replace, never duplicate. */
  toastId?: string;
  title: string;
  description?: string | undefined;
  type?: string | undefined;
  /** Deep link: panel to open from the bell (UX §13). */
  panelId?: string | undefined;
  /** Epoch milliseconds when the toast was raised. */
  at: number;
  read: boolean;
}

export interface NotificationInput {
  toastId?: string;
  title: string;
  description?: string | undefined;
  type?: string | undefined;
  panelId?: string | undefined;
}

export const NOTIFICATION_CAP = 50;

/** Prepend one record, trimming to the cap. Pure; input never mutated. */
export function appendNotification(
  list: readonly NotificationRecord[],
  record: NotificationRecord,
  cap = NOTIFICATION_CAP,
): NotificationRecord[] {
  return [record, ...list].slice(0, Math.max(0, cap));
}

/**
 * Insert or replace by toast id (UX phase 26): a toast that updates
 * (promise loading → success, suppressed → revived) keeps one record
 * showing its latest outcome. A changed record moves to the front
 * and is unread again; an identical re-record changes nothing, so
 * the badge never counts the same event twice. Pure.
 */
export function upsertNotification(
  list: readonly NotificationRecord[],
  record: NotificationRecord,
  cap = NOTIFICATION_CAP,
): NotificationRecord[] {
  if (record.toastId) {
    const existing = list.find((entry) => entry.toastId === record.toastId);
    if (existing) {
      if (
        existing.title === record.title &&
        existing.description === record.description &&
        existing.type === record.type &&
        existing.panelId === record.panelId
      ) {
        return list as NotificationRecord[];
      }
      const rest = list.filter((entry) => entry.toastId !== record.toastId);
      return appendNotification(rest, { ...record, id: existing.id }, cap);
    }
  }
  return appendNotification(list, record, cap);
}

export function unreadNotificationCount(list: readonly NotificationRecord[]): number {
  return list.reduce((count, entry) => count + (entry.read ? 0 : 1), 0);
}

export function markAllNotificationsRead(
  list: readonly NotificationRecord[],
): NotificationRecord[] {
  return list.map((entry) => (entry.read ? entry : { ...entry, read: true }));
}

// --- session store ---------------------------------------------------------

let records: NotificationRecord[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function recordNotification(input: NotificationInput): void {
  // In-progress work is not a notification; the outcome records when
  // the toast updates out of loading (UX phase 26).
  if (input.type === 'loading') return;
  const title = input.title.trim();
  if (!title) return;
  const before = records;
  records = upsertNotification(records, {
    id: nextId,
    ...(input.toastId ? { toastId: input.toastId } : {}),
    title,
    ...(input.description ? { description: input.description } : {}),
    ...(input.type ? { type: input.type } : {}),
    ...(input.panelId ? { panelId: input.panelId } : {}),
    at: Date.now(),
    read: false,
  });
  if (records === before) return;
  // Only consume an id when a genuinely new record was inserted.
  if (before.length === 0 || records[0]?.id === nextId) nextId++;
  emit();
}

export function markNotificationsRead(): void {
  if (unreadNotificationCount(records) === 0) return;
  records = markAllNotificationsRead(records);
  emit();
}

export function clearNotifications(): void {
  if (records.length === 0) return;
  records = [];
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getNotifications(): NotificationRecord[] {
  return records;
}

export function useNotifications(): NotificationRecord[] {
  return useSyncExternalStore(subscribe, getNotifications, getNotifications);
}
