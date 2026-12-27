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
  title: string;
  description?: string;
  type?: string;
  /** Epoch milliseconds when the toast was raised. */
  at: number;
  read: boolean;
}

export interface NotificationInput {
  title: string;
  description?: string;
  type?: string;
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
  const title = input.title.trim();
  if (!title) return;
  records = appendNotification(records, {
    id: nextId++,
    title,
    ...(input.description ? { description: input.description } : {}),
    ...(input.type ? { type: input.type } : {}),
    at: Date.now(),
    read: false,
  });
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

export function useNotifications(): NotificationRecord[] {
  return useSyncExternalStore(
    subscribe,
    () => records,
    () => records,
  );
}
