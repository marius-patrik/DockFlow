import type { TiptapNode } from '@dockflow/client/lib/document-types';
import { parseTypstInlines } from './parse-typst-inlines';

export function paragraphNode(text: string): TiptapNode {
  const content = parseTypstInlines(text.trim());
  return content.length ? { type: 'paragraph', content } : { type: 'paragraph' };
}
