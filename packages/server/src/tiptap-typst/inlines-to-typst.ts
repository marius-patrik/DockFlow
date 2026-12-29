import type { TiptapNode } from '@dockflow/client/lib/document-types';
import { inlineToTypst } from './inline-to-typst';

export function inlinesToTypst(node: TiptapNode, unsupported: Set<string>): string {
  return (node.content ?? []).map((child) => inlineToTypst(child, unsupported)).join('');
}
