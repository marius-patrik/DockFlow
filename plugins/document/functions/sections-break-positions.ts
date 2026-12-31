import type { TiptapNode } from '@dockflow/lib/document-types';

export function breakPositions(content: TiptapNode[]): number[] {
  const out: number[] = [];
  content.forEach((node, i) => {
    if (node?.type === 'sectionBreak') out.push(i);
  });
  return out;
}
