import { useSyncExternalStore } from 'react';
import type { FileClipboard } from './clipboard-types';
import { fileClipboardState } from './file-clipboard-state';

export function useFileClipboard(): FileClipboard | null {
  useSyncExternalStore(
    (listener) => {
      fileClipboardState.listeners.add(listener);
      return () => fileClipboardState.listeners.delete(listener);
    },
    () => fileClipboardState.current,
    () => fileClipboardState.current,
  );
  return fileClipboardState.current;
}
