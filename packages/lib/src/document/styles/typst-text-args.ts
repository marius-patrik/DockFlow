import type { ResolvedDocumentStyle } from '@dockflow/lib/document/styles/document-styles';

export function typstTextArgs(resolved: ResolvedDocumentStyle): string[] {
  const { character } = resolved;
  const args: string[] = [];
  if (character.format.fontFamily) args.push(`font: "${character.format.fontFamily}"`);
  if (character.format.fontSizePt) args.push(`size: ${character.format.fontSizePt}pt`);
  if (character.color) args.push(`fill: rgb("${character.color}")`);
  if (character.format.spacingPt) args.push(`tracking: ${character.format.spacingPt}pt`);
  return args;
}
