import type { DocumentStyle } from './document-styles';
import { normalizeCustomStyles } from './normalize-custom-styles';
import type { CapturedFormatting } from './style-shortcut-types';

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
