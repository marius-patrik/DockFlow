import type { TiptapNode } from '@dockflow/client/lib/document-types';

export function aligned(node: TiptapNode, body: string): string {
  const align = node.attrs?.textAlign;
  if (align === 'center' || align === 'right') return `#align(${align})[${body}]`;
  // Typst alignment has no justify value; justification is a par option.
  if (align === 'justify') return `#par(justify: true)[${body}]`;
  return body;
}
