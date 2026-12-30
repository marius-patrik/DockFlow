import type { TiptapNode } from '@dockflow/lib/document-types';
import { normalizeIndexMark } from './normalize-index-mark';
import type { IndexMark } from './references';
import { walkNodes } from './walk-nodes';

export function collectIndexMarks(doc: TiptapNode): IndexMark[] {
  const marks: IndexMark[] = [];
  walkNodes(doc, (node) => {
    if (node.type === 'indexMark') marks.push(normalizeIndexMark(node.attrs));
  });
  return marks.filter((mark) => mark.main);
}
