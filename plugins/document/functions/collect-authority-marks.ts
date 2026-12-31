import type { TiptapNode } from '@dockflow/lib/document-types';
import type { AuthorityMark } from './references';
import { str } from './references-str';
import { walkNodes } from './walk-nodes';

export function collectAuthorityMarks(doc: TiptapNode): AuthorityMark[] {
  const marks: AuthorityMark[] = [];
  walkNodes(doc, (node) => {
    if (node.type !== 'authorityMark') return;
    const v = (node.attrs ?? {}) as Record<string, unknown>;
    const longCitation = str(v.longCitation, 1000);
    if (!longCitation) return;
    marks.push({
      category: str(v.category, 200) || 'Cases',
      longCitation,
      shortCitation: str(v.shortCitation, 500),
    });
  });
  return marks;
}
