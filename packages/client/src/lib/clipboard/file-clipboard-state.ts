import type { FileClipboard } from './clipboard-types';

/** Shared internal file-clipboard state. */
export const fileClipboardState: { current: FileClipboard | null; listeners: Set<() => void> } = {
  current: null,
  listeners: new Set(),
};
