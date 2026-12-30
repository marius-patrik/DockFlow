import type { PreviewOpenDecision, PreviewOpenInput } from './preview-tabs';

export function decidePreviewOpen(input: PreviewOpenInput): PreviewOpenDecision {
  const { enabled, permanent, currentPreview, path, previewDirty, alreadyOpen } = input;
  if (!enabled || permanent) {
    return { preview: currentPreview === path ? null : currentPreview, closePreview: null };
  }
  if (alreadyOpen) {
    // Focusing an existing permanent tab never creates/replaces a preview.
    return { preview: currentPreview === path ? null : currentPreview, closePreview: null };
  }
  if (currentPreview === path) return { preview: path, closePreview: null };
  return {
    preview: path,
    closePreview: currentPreview && !previewDirty ? currentPreview : null,
  };
}
