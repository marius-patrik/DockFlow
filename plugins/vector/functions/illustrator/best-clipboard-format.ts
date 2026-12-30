import { CLIPBOARD_FORMATS, type ClipboardFormat } from './format-fidelity';

export function bestClipboardFormat(target: string): ClipboardFormat {
  if (target === 'dockflow') return CLIPBOARD_FORMATS[0];
  if (target === 'vector-editor') return CLIPBOARD_FORMATS[1];
  if (target === 'print') return CLIPBOARD_FORMATS[2];
  return CLIPBOARD_FORMATS[3];
}
