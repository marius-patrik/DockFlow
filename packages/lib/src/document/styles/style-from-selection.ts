import type {
  DocumentStyle,
  DocumentStyleKind,
} from '@dockflow/lib/document/styles/document-styles';
import { normalizeCustomStyles } from '@dockflow/lib/document/styles/normalize-custom-styles';
import { slugify } from '@dockflow/lib/document/styles/slugify';
import type { CapturedFormatting } from '@dockflow/lib/document/styles/style-shortcut-types';

/** New user style from the selection's formatting (Word create style). */
export function styleFromSelection(
  name: string,
  kind: DocumentStyleKind,
  captured: CapturedFormatting,
  existing: DocumentStyle[],
  suffix: string,
): DocumentStyle {
  const base = `user-${slugify(name)}`;
  let id = `${base}-${
    suffix
      .replace(/[^a-z0-9]/gi, '')
      .toLowerCase()
      .slice(0, 8) || '1'
  }`;
  let counter = 2;
  while (existing.some((style) => style.id === id)) {
    id = `${base}-${counter}`;
    counter += 1;
  }
  return normalizeCustomStyles([
    {
      id,
      name: name.trim() || 'My style',
      kind,
      basedOn: kind === 'paragraph' ? captured.paragraphStyleId : captured.characterStyleId,
      next: kind === 'paragraph' ? 'normal' : null,
      quickStyle: true,
      recommended: true,
      textAlign: kind === 'paragraph' ? captured.textAlign : null,
      paragraph: kind === 'paragraph' ? captured.paragraph : {},
      character: captured.character,
      priority: 100 + existing.length,
    },
  ])[0]!;
}
