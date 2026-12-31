import { EMPTY_CHARACTER_FORMAT } from '@dockflow/lib/document/character-format';
import { normalizeCharacterFormat } from '@dockflow/lib/document/normalize-character-format';
import { normalizeParagraphFormat } from '@dockflow/lib/document/normalize-paragraph-format';
import { EMPTY_PARAGRAPH_FORMAT } from '@dockflow/lib/document/paragraph-format';
import { documentStyle } from '@dockflow/lib/document/styles/document-style';
import {
  DOCUMENT_STYLES,
  type DocumentStyle,
  EMPTY_STYLE_CHARACTER,
  type ResolvedDocumentStyle,
  type StyleCharacter,
  type StyleTextAlign,
} from '@dockflow/lib/document/styles/document-styles';

/**
 * Resolve a style through its based-on chain (cycle-safe): nearer
 * styles win per property. Returns null for unknown ids.
 */
export function resolveDocumentStyle(
  id: unknown,
  catalogue: DocumentStyle[] = DOCUMENT_STYLES,
): ResolvedDocumentStyle | null {
  const style = documentStyle(id, catalogue);
  if (!style) return null;
  const chain: DocumentStyle[] = [];
  const seen = new Set<string>();
  let current: DocumentStyle | null = style;
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    chain.unshift(current);
    current = current.basedOn ? documentStyle(current.basedOn, catalogue) : null;
  }
  let textAlign: StyleTextAlign | null = null;
  const paragraph: Record<string, unknown> = { ...EMPTY_PARAGRAPH_FORMAT };
  const character: StyleCharacter = { ...EMPTY_STYLE_CHARACTER, format: {} };
  const format: Record<string, unknown> = { ...EMPTY_CHARACTER_FORMAT };
  for (const entry of chain) {
    if (entry.textAlign) textAlign = entry.textAlign;
    Object.assign(paragraph, entry.paragraph);
    const { format: entryFormat, ...flags } = entry.character;
    Object.assign(character, flags);
    Object.assign(format, entryFormat ?? {});
  }
  return {
    style,
    textAlign,
    paragraph: normalizeParagraphFormat(paragraph),
    character: { ...character, format: normalizeCharacterFormat(format) },
  };
}
