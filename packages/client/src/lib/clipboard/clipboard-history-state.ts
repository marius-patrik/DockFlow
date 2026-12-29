import type { ClipboardHistoryItem, ClipboardSyncHandler } from './clipboard-types';
import { loadLocalClipboardHistory } from './load-local-clipboard-history';

/** Shared mutable history store state; one owner for every history function. */
export const clipboardHistoryState: {
  items: ClipboardHistoryItem[];
  version: number;
  listeners: Set<() => void>;
  syncHandler: ClipboardSyncHandler | null;
  localCounter: number;
  /** Account owning the in-memory mirror (null = anonymous). */
  accountId: string | null;
} = {
  items: loadLocalClipboardHistory(),
  version: 0,
  listeners: new Set(),
  syncHandler: null,
  localCounter: 0,
  accountId: null,
};
