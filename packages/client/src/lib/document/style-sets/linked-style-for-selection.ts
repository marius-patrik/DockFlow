import { type DocumentStyle, documentStyle } from '../styles';

/**
 * Linked-style application rule: a linked paragraph style applied to
 * a partial selection applies its character twin instead; applied to
 * a whole paragraph it applies the paragraph style. Symmetrically a
 * linked character style over a whole paragraph applies the
 * paragraph twin.
 */
export function linkedStyleForSelection(
  style: DocumentStyle,
  selectionCoversParagraph: boolean,
  catalogue: DocumentStyle[],
): DocumentStyle {
  if (!style.linkedId) return style;
  const twin = documentStyle(style.linkedId, catalogue);
  if (!twin) return style;
  if (style.kind === 'paragraph' && !selectionCoversParagraph) return twin;
  if (style.kind === 'character' && selectionCoversParagraph) return twin;
  return style;
}
