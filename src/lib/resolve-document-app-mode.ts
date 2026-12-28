/** App modes of the unified Document app: rich document or code buffer. */
export type DocumentAppMode = 'rich' | 'code';

export const DOCUMENT_APP_MODE_KEY = 'dockflow-document-app-mode';

/**
 * Resolve the Document app mode for a panel instance. Document always
 * opens rich (WYSIWYG); Monaco is code mode only, entered explicitly
 * in-session via the titlebar toggle. The legacy Code panel id
 * (`editor`, restored from saved layouts) is the one exception: it
 * restores in code mode. A persisted choice never turns Document
 * into a bare Monaco editor on open.
 */
export function resolveDocumentAppMode(
  panelId: string | null | undefined,
  _stored?: unknown,
): DocumentAppMode {
  return panelId === 'editor' ? 'code' : 'rich';
}
