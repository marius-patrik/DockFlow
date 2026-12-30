import { ALT_NODE_KINDS, type DocNode, MODEL_ATTR } from './accessibility-model';
import { asNode } from './as-node';
import { modelOf } from './model-of';
import { nodeAtPath } from './node-at-path';
import { normalizeAltText } from './normalize-alt-text';

/** Write alt text back to the node's own storage; returns a new doc. */
export function applyAltText(doc: unknown, path: number[], altInput: unknown): unknown {
  const alt = normalizeAltText(altInput);
  const clone = JSON.parse(JSON.stringify(asNode(doc))) as DocNode;
  const root: DocNode = clone.type === 'doc' ? clone : { type: 'doc', content: [clone] };
  const node = nodeAtPath(root, path);
  if (!node?.type) return doc;
  const kind = ALT_NODE_KINDS[node.type];
  if (!kind) return doc;
  node.attrs = { ...(node.attrs ?? {}) };
  if (kind === 'picture') {
    const format = (
      node.attrs.pictureFormat && typeof node.attrs.pictureFormat === 'object'
        ? node.attrs.pictureFormat
        : {}
    ) as Record<string, unknown>;
    node.attrs.pictureFormat = {
      ...format,
      altText: alt.description,
      altTitle: alt.title,
      decorative: alt.decorative,
    };
    node.attrs.alt = alt.decorative ? '' : alt.description;
    return root;
  }
  const modelAttr = MODEL_ATTR[kind];
  if (modelAttr) {
    const model = modelOf(node, kind);
    node.attrs[modelAttr] = {
      ...model,
      altText: alt.description,
      altTitle: alt.title,
      decorative: alt.decorative,
    };
    return root;
  }
  node.attrs.altText = alt.description;
  node.attrs.altTitle = alt.title;
  node.attrs.decorative = alt.decorative;
  return root;
}
