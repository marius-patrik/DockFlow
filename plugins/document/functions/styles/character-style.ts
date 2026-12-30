import type { DocumentStyle, StyleCharacter } from './document-styles';

export function characterStyle(
  id: string,
  name: string,
  character: Partial<StyleCharacter>,
  partial: Partial<DocumentStyle> = {},
): DocumentStyle {
  return {
    id,
    name,
    kind: 'character',
    basedOn: null,
    next: null,
    quickStyle: true,
    recommended: true,
    textAlign: null,
    paragraph: {},
    character,
    shortcut: null,
    hidden: false,
    priority: 100,
    custom: false,
    ...partial,
  };
}
