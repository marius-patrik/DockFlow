import type { DocumentStyle } from '@dockflow/lib/document/styles/document-styles';
import { normalizeCustomStyles } from '@dockflow/lib/document/styles/normalize-custom-styles';

/** Merge imported styles into the document's set (import wins by id). */
export function mergeImportedStyles(
  current: DocumentStyle[],
  imported: DocumentStyle[],
): DocumentStyle[] {
  const byId = new Map(current.map((style) => [style.id, style]));
  for (const style of imported) byId.set(style.id, style);
  return normalizeCustomStyles([...byId.values()]);
}
