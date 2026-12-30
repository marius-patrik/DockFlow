/** Keep Open / edit: the named file stops being the preview tab. */
export function keepPreviewOpen(currentPreview: string | null, path: string): string | null {
  return currentPreview === path ? null : currentPreview;
}
