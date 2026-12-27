/** Shared clipboard-manager UI state. */
export const clipboardManagerState: {
  open: boolean;
  listeners: Set<() => void>;
  lastEditable: HTMLElement | null;
  captureInstalled: boolean;
} = { open: false, listeners: new Set(), lastEditable: null, captureInstalled: false };
