import { characterFormatStyle } from '@dockflow/lib/document/character-format-style';
import type { ResolvedDocumentStyle } from '@dockflow/lib/document/styles/document-styles';

/** Inline CSS for a style's character properties (editor rendering). */
export function styleCharacterCss(resolved: ResolvedDocumentStyle): string {
  const { character } = resolved;
  const parts: string[] = [];
  if (character.bold) parts.push('font-weight: var(--font-weight-bold)');
  if (character.italic) parts.push('font-style: italic');
  if (character.underline) parts.push('text-decoration-line: underline');
  if (character.allCaps) parts.push('text-transform: uppercase');
  if (character.smallCaps) parts.push('font-variant-caps: small-caps');
  if (character.color) parts.push(`color: ${character.color}`);
  const formatCss = characterFormatStyle(character.format);
  if (formatCss) parts.push(formatCss);
  return parts.join('; ');
}
