import type { TiptapNode } from '@dockflow/client/lib/document-types';
import { paragraphNode } from './paragraph-node';

interface ParsedListItem {
  depth: number;
  text: string;
  checked: boolean | null;
  ordered: boolean;
}

/** Build a (possibly nested) list node from `-`/`+` markup lines. */
export function listNodeFromLines(
  lines: string[],
  attrs?: Record<string, unknown>,
): TiptapNode | null {
  const items: ParsedListItem[] = [];
  for (const line of lines) {
    const m = /^(\s*)([-+])\s+(?:\[([ xX])\]\s+)?(.*)$/.exec(line);
    if (!m) continue;
    items.push({
      depth: Math.floor(m[1]!.length / 2),
      text: m[4] ?? '',
      checked: m[3] === undefined ? null : m[3].toLowerCase() === 'x',
      ordered: m[2] === '+',
    });
  }
  if (items.length === 0) return null;
  const task = items.some((item) => item.checked !== null);
  const build = (start: number, depth: number): { node: TiptapNode; next: number } => {
    const ordered = items[start]?.ordered === true;
    const content: TiptapNode[] = [];
    let index = start;
    while (index < items.length && items[index]!.depth >= depth) {
      if (items[index]!.depth > depth) {
        // Nested list belongs to the previous item.
        const nested = build(index, items[index]!.depth);
        const parent = content[content.length - 1];
        if (parent) parent.content = [...(parent.content ?? []), nested.node];
        index = nested.next;
        continue;
      }
      const item = items[index]!;
      content.push({
        type: task ? 'taskItem' : 'listItem',
        ...(task ? { attrs: { checked: item.checked === true } } : {}),
        content: [paragraphNode(item.text)],
      });
      index += 1;
    }
    return {
      node: {
        type: task ? 'taskList' : ordered ? 'orderedList' : 'bulletList',
        ...(depth === 0 && attrs && Object.keys(attrs).length ? { attrs } : {}),
        content,
      },
      next: index,
    };
  };
  return build(0, items[0]!.depth).node;
}
