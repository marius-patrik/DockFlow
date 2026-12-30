import type { ClipboardKind, ClipboardPayload } from './clipboard-types';

export function previewFor(kind: ClipboardKind, payload: ClipboardPayload): string {
  if (kind === 'image') return 'Image';
  if (kind === 'files') {
    const files = payload.files ?? [];
    return files.length === 1 ? (files[0] ?? '') : `${files.length} files: ${files.join(', ')}`;
  }
  return (payload.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
}
