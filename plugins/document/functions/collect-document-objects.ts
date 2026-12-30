import {
  ARRANGE_NODE_KINDS,
  type ArrangeObjectKind,
  type DocumentObject,
  type JsonNode,
} from './arrange';
import { normalizeObjectArrange } from './normalize-object-arrange';

function objectName(node: JsonNode, kind: ArrangeObjectKind, ordinal: number): string {
  const arrange = normalizeObjectArrange(node.attrs?.arrange);
  if (arrange.name) return arrange.name;
  const model = (node.attrs?.shape ??
    node.attrs?.drawing ??
    node.attrs?.chart ??
    node.attrs?.smartArt) as Record<string, unknown> | undefined;
  const label =
    (typeof model?.altText === 'string' && model.altText) ||
    (typeof model?.text === 'string' && model.text) ||
    (typeof node.attrs?.alt === 'string' && node.attrs.alt) ||
    '';
  const kindLabel = kind === 'smartart' ? 'SmartArt' : kind[0]!.toUpperCase() + kind.slice(1);
  return label ? `${kindLabel}: ${String(label).slice(0, 40)}` : `${kindLabel} ${ordinal}`;
}

/** Every arrangeable object in document order (Selection pane source). */
export function collectDocumentObjects(doc: unknown): DocumentObject[] {
  const objects: DocumentObject[] = [];
  const ordinals = new Map<ArrangeObjectKind, number>();
  const walk = (node: JsonNode) => {
    const kind = node.type ? ARRANGE_NODE_KINDS[node.type] : undefined;
    if (kind) {
      const shape = node.attrs?.shape as Record<string, unknown> | undefined;
      const resolvedKind: ArrangeObjectKind =
        kind === 'shape' && typeof shape?.text === 'string' && shape.text ? 'textbox' : kind;
      const ordinal = (ordinals.get(resolvedKind) ?? 0) + 1;
      ordinals.set(resolvedKind, ordinal);
      objects.push({
        index: objects.length,
        kind: resolvedKind,
        name: objectName(node, resolvedKind, ordinal),
        arrange: normalizeObjectArrange(node.attrs?.arrange),
      });
      if (kind === 'table') return; // cells hold their own objects separately
    }
    for (const child of node.content ?? []) walk(child);
  };
  if (doc && typeof doc === 'object') walk(doc as JsonNode);
  return objects;
}
