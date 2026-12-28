/** App modes of the unified Document app: rich document or code buffer. */
export type DocumentAppMode = 'rich' | 'code';

export const DOCUMENT_APP_MODE_KEY = 'dockflow-document-app-mode';

/**
 * Resolve the Document app mode for a panel instance. The legacy Code
 * panel id (`editor`, restored from saved layouts) opens in code mode;
 * otherwise the persisted choice wins, junk resolving to rich.
 */
export function resolveDocumentAppMode(
  panelId: string | null | undefined,
  stored: unknown,
): DocumentAppMode {
  if (panelId === 'editor') return 'code';
  return stored === 'code' ? 'code' : 'rich';
}
