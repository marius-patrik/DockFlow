import type { DocumentStyle } from '@dockflow/lib/document/styles/document-styles';
import { normalizeCustomStyles } from '@dockflow/lib/document/styles/normalize-custom-styles';
import type { CapturedFormatting } from '@dockflow/lib/document/styles/style-shortcut-types';

/** Update a style's formatting to match the selection (keeps identity). */
export function styleUpdatedFromSelection(
  style: DocumentStyle,
  captured: CapturedFormatting,
): DocumentStyle {
  return normalizeCustomStyles([
    {
      ...style,
      textAlign: style.kind === 'paragraph' ? captured.textAlign : null,
      paragraph: style.kind === 'paragraph' ? captured.paragraph : {},
      character: captured.character,
    },
  ])[0]!;
}
