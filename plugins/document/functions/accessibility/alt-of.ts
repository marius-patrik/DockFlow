import type { AltText, AltTextKind, DocNode } from './accessibility-model';
import { modelOf } from './model-of';
import { normalizeAltText } from './normalize-alt-text';

export function altOf(node: DocNode, kind: AltTextKind): AltText {
  const attrs = node.attrs ?? {};
  if (kind === 'picture') {
    const format = (
      attrs.pictureFormat && typeof attrs.pictureFormat === 'object' ? attrs.pictureFormat : {}
    ) as Record<string, unknown>;
    return normalizeAltText({
      title: format.altTitle ?? attrs.altTitle,
      description: format.altText ?? attrs.alt,
      decorative: format.decorative ?? attrs.decorative,
    });
  }
  const model = modelOf(node, kind);
  return normalizeAltText({
    title: model.altTitle ?? attrs.altTitle,
    description: model.altText ?? attrs.altText ?? attrs.alt,
    decorative: model.decorative ?? attrs.decorative,
  });
}
