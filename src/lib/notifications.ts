import { useSyncExternalStore } from 'react';

/**
 * Notification centre history (VS Code parity slice 6 remainder, general
 * customisation): every toast the app raises is recorded here so the
 * status-bar bell can show what was missed — including toasts suppressed
 * by do-not-disturb or zen silent notifications, which never render.
 * Session-scoped (like VS Code's centre), capped, newest first.
 * Decision entries (UX §13: error/warning toasts carrying an action)
 * are the inbox half: they stay unread, survive the cap and
 * clear-all, and leave only when their action runs — a missed or
 * dismissed toast never silently drops a choice the user owes.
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
  /** Needs a user decision; retained until its action runs. */
  decision?: boolean | undefined;
  /** Visible label of the decision action, when plain text. */
  actionLabel?: string | undefined;
}

export interface NotificationInput {
  toastId?: string;
  title: string;
  description?: string | undefined;
  type?: string | undefined;
  panelId?: string | undefined;
  decision?: boolean | undefined;
  action?: { label?: string | undefined; onClick: () => void } | undefined;
}

export const NOTIFICATION_CAP = 50;

/** Prepend one record, trimming to the cap. Pure; input never mutated. */
export function appendNotification(
  list: readonly NotificationRecord[],
  record: NotificationRecord,
  cap = NOTIFICATION_CAP,
): NotificationRecord[] {
  const next = [record, ...list];
  // The cap trims history, never pending decisions.
  const decisions = next.filter((entry) => entry.decision);
  const history = next.filter((entry) => !entry.decision).slice(0, Math.max(0, cap));
  const kept = new Set([...decisions, ...history]);
  return next.filter((entry) => kept.has(entry));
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
        existing.panelId === record.panelId &&
        existing.decision === record.decision &&
        existing.actionLabel === record.actionLabel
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
  // Opening the centre reads history; a pending decision stays
  // unread until its action runs.
  return list.map((entry) => (entry.read || entry.decision ? entry : { ...entry, read: true }));
}

// --- session store ---------------------------------------------------------

let records: NotificationRecord[] = [];
let nextId = 1;
/** Decision action handlers by toast id, session-scoped like records. */
const decisionHandlers = new Map<string, () => void>();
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
    ...(input.decision ? { decision: true } : {}),
    ...(input.action?.label ? { actionLabel: input.action.label } : {}),
    at: Date.now(),
    read: false,
  });
  if (input.toastId) {
    if (input.decision && input.action) decisionHandlers.set(input.toastId, input.action.onClick);
    else decisionHandlers.delete(input.toastId);
  }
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
  // Clear-all clears history; pending decisions stay owed.
  const kept = records.filter((entry) => entry.decision);
  if (kept.length === records.length) return;
  records = kept;
  emit();
}

/** A decision was taken (action ran): its inbox entry leaves. */
export function resolveNotification(toastId: string): void {
  decisionHandlers.delete(toastId);
  if (!records.some((entry) => entry.toastId === toastId && entry.decision)) return;
  records = records.filter((entry) => !(entry.toastId === toastId && entry.decision));
  emit();
}

/** Run a decision entry's action from the inbox; resolves it. */
export function runNotificationAction(id: number): boolean {
  const entry = records.find((candidate) => candidate.id === id && candidate.decision);
  if (!entry?.toastId) return false;
  const handler = decisionHandlers.get(entry.toastId);
  if (!handler) return false;
  resolveNotification(entry.toastId);
  handler();
  return true;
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
