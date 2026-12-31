import type { ResolvedDocumentStyle } from './document-styles';
import { typstTextArgs } from './typst-text-args';

export function typstCharacterWrap(resolved: ResolvedDocumentStyle, body: string): string {
  const { character } = resolved;
  let out = body;
  if (character.smallCaps) out = `#smallcaps[${out}]`;
  if (character.allCaps) out = `#upper[${out}]`;
  if (character.underline) out = `#underline[${out}]`;
  if (character.italic) out = `#emph[${out}]`;
  if (character.bold) out = `#strong[${out}]`;
  const textArgs = typstTextArgs(resolved);
  if (textArgs.length) out = `#text(${textArgs.join(', ')})[${out}]`;
  return out;
}
