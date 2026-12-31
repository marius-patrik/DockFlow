import { documentPathFromPanelId } from '@dockflow/plugin-document/functions/document';

/**
 * File path of the ACTIVE panel, derived from its Dockview id
 * (`editor:<path>`, `document:<path>`, legacy `pdf:<path>`); null when
 * the active panel is not a file editor. This — not the persisted
 * `selectedFile`, which is only ever set (never cleared on tab close /
 * switch to a non-editor panel) — is what file-tree/search/outline
 * highlighting must track, so closing or switching away from a file
 * tab clears its highlight immediately.
 */
export function activeFilePathFromPanelId(id: string | null | undefined): string | null {
  if (!id) return null;
  if (id.startsWith('editor:')) return id.slice('editor:'.length);
  return documentPathFromPanelId(id);
}
