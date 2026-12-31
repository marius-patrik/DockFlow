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

/** Mutable notification records shared by the split notifications units. */
export const notificationsState: { records: NotificationRecord[] } = { records: [] };

/** Decision action handlers by toast id, session-scoped like records. */
export const decisionHandlers = new Map<string, () => void>();

export const listeners = new Set<() => void>();
