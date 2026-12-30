import type { CollectedContentControl, ContentControl, DocNode } from './content-controls';
import { normalizeContentControl } from './normalize-content-control';

export function collectContentControls(doc: unknown): CollectedContentControl[] {
  const found: CollectedContentControl[] = [];
  const root = (doc ?? {}) as DocNode;
  const push = (
    control: ContentControl,
    blockIndex: number,
    parentId: string | null,
    ancestorIds: string[],
  ) => {
    found.push({ control, blockIndex, index: found.length, parentId, ancestorIds });
    for (const child of control.children) {
      push(child, blockIndex, control.id, [...ancestorIds, control.id]);
    }
  };
  const walk = (node: DocNode, blockIndex: number) => {
    if (node.type === 'contentControl') {
      push(normalizeContentControl(node.attrs?.control), blockIndex, null, []);
    }
    for (const child of node.content ?? []) walk(child, blockIndex);
  };
  (root.content ?? []).forEach((block, index) => {
    walk(block, index);
  });
  return found;
}
