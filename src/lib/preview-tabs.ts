/**
 * Preview (ephemeral) editor tabs — general customisation, any profile.
 * When `editor.previewTabs` is on, a single-click open reuses one preview
 * slot: the previous preview tab closes (unless dirty) and the new file
 * takes its place, shown italic. Double-click, editing (dirty), or
 * Keep Open makes the tab permanent. Pure decision logic; layout.ts
 * applies it to Dockview, the store mirrors the preview path.
 */
export interface PreviewOpenInput {
  enabled: boolean;
  /** Explicit permanent open (double-click, Keep Open, programmatic). */
  permanent: boolean;
  currentPreview: string | null;
  path: string;
  /** Current preview tab has unsaved changes — never auto-close it. */
  previewDirty: boolean;
  /** Target file already has an open (permanent) tab. */
  alreadyOpen: boolean;
}

export interface PreviewOpenDecision {
  /** Preview path after this open (null = no preview tab). */
  preview: string | null;
  /** Previous preview path to close, if any. */
  closePreview: string | null;
}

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

/** Keep Open / edit: the named file stops being the preview tab. */
export function keepPreviewOpen(currentPreview: string | null, path: string): string | null {
  return currentPreview === path ? null : currentPreview;
}
