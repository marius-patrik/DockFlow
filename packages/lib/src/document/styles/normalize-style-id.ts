import { documentStyle } from '@dockflow/lib/document/styles/document-style';
import {
  DOCUMENT_STYLES,
  type DocumentStyle,
  type DocumentStyleKind,
} from '@dockflow/lib/document/styles/document-styles';

/** Valid style id of the given kind, else null (unknown ids never render). */
export function normalizeStyleId(
  id: unknown,
  kind: DocumentStyleKind,
  catalogue: DocumentStyle[] = DOCUMENT_STYLES,
): string | null {
  const style = documentStyle(id, catalogue);
  return style && style.kind === kind ? style.id : null;
}
