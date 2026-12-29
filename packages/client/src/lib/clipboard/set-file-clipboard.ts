import type { FileClipboard } from './clipboard-types';
import { fileClipboardState } from './file-clipboard-state';
import { recordClipboard } from './record-clipboard';

export function setFileClipboard(next: FileClipboard | null) {
  fileClipboardState.current = next;
  for (const listener of fileClipboardState.listeners) listener();
  if (next) {
    recordClipboard({ files: next.paths }, next.mode === 'cut' ? 'Files (cut)' : 'Files');
  }
}
