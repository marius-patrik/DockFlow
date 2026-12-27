import type { FileClipboard } from './clipboard-types';
import { fileClipboardState } from './file-clipboard-state';

export function getFileClipboard(): FileClipboard | null {
  return fileClipboardState.current;
}
