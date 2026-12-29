export type ClipboardKind = 'text' | 'html' | 'image' | 'files';

export interface ClipboardPayload {
  text?: string | undefined;
  html?: string | undefined;
  /** Image as a data: URL (history-friendly). */
  imageDataUrl?: string | undefined;
  imageBlob?: Blob | undefined;
  /** Workspace-relative file paths (internal file clipboard). */
  files?: string[] | undefined;
}

export interface ClipboardHistoryItem {
  localId: string;
  serverId: number | null;
  kind: ClipboardKind;
  text: string | null;
  html: string | null;
  imageDataUrl: string | null;
  preview: string;
  source: string | null;
  pinned: boolean;
  hash: string;
  createdAt: string;
  updatedAt: string;
}

export interface WriteOptions {
  /** Record in history (default true). Secrets must pass false. */
  history?: boolean;
  source?: string;
  /** Suppress the permission-denied toast. */
  quiet?: boolean;
}

export interface ClipboardSyncHandler {
  add: (item: ClipboardHistoryItem) => Promise<number | null>;
  remove: (serverId: number) => Promise<void>;
  setPinned: (serverId: number, pinned: boolean) => Promise<void>;
  clear: (keepPinned: boolean) => Promise<void>;
  prune: (limit: number) => Promise<void>;
}

export interface ClipboardContextProvider {
  canCut?: (target: HTMLElement | null) => boolean;
  canCopy?: (target: HTMLElement | null) => boolean;
  canPaste?: (target: HTMLElement | null) => boolean;
  canSelectAll?: (target: HTMLElement | null) => boolean;
  cut?: (target: HTMLElement | null) => void | Promise<void>;
  copy?: (target: HTMLElement | null) => void | Promise<void>;
  paste?: (target: HTMLElement | null) => void | Promise<void>;
  selectAll?: (target: HTMLElement | null) => void;
  /** Extra menu items above the clipboard section. */
  extraItems?: { id: string; label: string; disabled?: boolean; onSelect: () => void }[];
}

export interface FileClipboard {
  paths: string[];
  mode: 'copy' | 'cut';
}
