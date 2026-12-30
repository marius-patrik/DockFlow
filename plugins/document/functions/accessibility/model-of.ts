import { type AltTextKind, type DocNode, MODEL_ATTR } from './accessibility-model';

export function modelOf(node: DocNode, kind: AltTextKind): Record<string, unknown> {
  const attr = MODEL_ATTR[kind];
  const model = attr ? node.attrs?.[attr] : undefined;
  return model && typeof model === 'object' ? (model as Record<string, unknown>) : {};
}
