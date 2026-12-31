import type { DocumentStyle } from '@dockflow/lib/document/styles/document-styles';

export function paragraphStyle(
  id: string,
  name: string,
  partial: Partial<DocumentStyle> = {},
): DocumentStyle {
  return {
    id,
    name,
    kind: 'paragraph',
    basedOn: 'normal',
    next: 'normal',
    quickStyle: true,
    recommended: true,
    textAlign: null,
    paragraph: {},
    character: {},
    shortcut: null,
    hidden: false,
    priority: 100,
    custom: false,
    ...partial,
  };
}
