import type { VectorDocument, VectorNode } from './model';
import { proxyPaint } from './proxy-paint';
import { selectableTopLevel } from './selectable-top-level';
import type { SameCriterion } from './selection';
import { appearanceKey } from './selection-appearance-key';
import { findNode } from './selection-find-node';
import { paintKey } from './selection-paint-key';

function sameKey(doc: VectorDocument, node: VectorNode, criterion: SameCriterion): string {
  const fill = proxyPaint(node.appearance, 'fill');
  const stroke = proxyPaint(node.appearance, 'stroke');
  const strokeItem = node.appearance.items.find((i) => i.kind === 'stroke');
  switch (criterion) {
    case 'appearance':
      return appearanceKey(node.appearance);
    case 'appearance-attribute':
      return node.appearance.items.map((i) => i.kind).join('+');
    case 'blending-mode':
      return node.appearance.blendMode ?? 'normal';
    case 'fill-and-stroke':
      return `${paintKey(doc, fill)}|${paintKey(doc, stroke)}`;
    case 'fill-colour':
      return paintKey(doc, fill);
    case 'opacity':
      return String(node.appearance.opacity);
    case 'stroke-colour':
      return paintKey(doc, stroke);
    case 'stroke-weight':
      return String(strokeItem?.stroke?.weight ?? 0);
    case 'graphic-style': {
      const style = doc.graphicStyles.find(
        (s) => appearanceKey(s.appearance) === appearanceKey(node.appearance),
      );
      return style ? `style:${style.id}` : `own:${appearanceKey(node.appearance)}`;
    }
    case 'shape':
      return node.kind === 'shape' ? `shape:${node.shape}:${node.sides ?? ''}` : node.kind;
    case 'symbol-instance':
      return node.kind === 'symbol' ? `symbol:${node.symbolId}` : node.kind;
    case 'link-block-series':
      return node.kind === 'image' ? `link:${node.linkPath ?? node.src ?? ''}` : node.kind;
  }
}

/** Select > Same: top-level selectable nodes matching the reference node. */
export function selectSame(
  doc: VectorDocument,
  referenceId: string,
  criterion: SameCriterion,
): string[] {
  const reference = findNode(doc, referenceId);
  if (!reference) return [];
  const key = sameKey(doc, reference, criterion);
  const selectable = new Set(selectableTopLevel(doc));
  return doc.nodes
    .filter((n) => selectable.has(n.id) && sameKey(doc, n, criterion) === key)
    .map((n) => n.id);
}
