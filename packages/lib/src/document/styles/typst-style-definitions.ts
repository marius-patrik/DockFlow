import { DOCUMENT_STYLES, type DocumentStyle } from '@dockflow/lib/document/styles/document-styles';
import { resolveDocumentStyle } from '@dockflow/lib/document/styles/resolve-document-style';
import { typstCharacterWrap } from '@dockflow/lib/document/styles/typst-character-wrap';
import { typstParagraphWrap } from '@dockflow/lib/document/styles/typst-paragraph-wrap';
import { typstStyleFunction } from '@dockflow/lib/document/styles/typst-style-function';

/**
 * Typst `#let` definitions for the given styles, resolved through
 * based-on. Paragraph styles wrap in block/par/align; character
 * styles wrap the run. The serializer emits these once per document
 * and calls `#dockflow-style-<id>[…]` per styled block/run, so the
 * style name round-trips instead of flattening to direct formatting.
 */
export function typstStyleDefinitions(
  ids: Iterable<string>,
  catalogue: DocumentStyle[] = DOCUMENT_STYLES,
): string[] {
  const definitions: string[] = [];
  for (const id of [...new Set(ids)].sort()) {
    const resolved = resolveDocumentStyle(id, catalogue);
    if (!resolved || (resolved.style.id === 'normal' && !resolved.style.custom)) continue;
    let body = typstCharacterWrap(resolved, '#body');
    if (resolved.style.kind === 'paragraph') body = typstParagraphWrap(resolved, body);
    // The right-hand side of #let is code mode: the outermost call
    // takes no leading # (inner content brackets are markup again).
    definitions.push(`#let ${typstStyleFunction(id)}(body) = ${body.replace(/^#/, '')}`);
  }
  return definitions;
}
