/**
 * Account-scoped persistence for composer attachments (UX §20
 * Agent panel): an account switch never surfaces the previous
 * account's files, and storage failures are silent — recovery is
 * a convenience, never a crash. Read-modify-write per draft id so
 * two composers cannot clobber each other's entries.
 */
export interface AttachmentStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}
