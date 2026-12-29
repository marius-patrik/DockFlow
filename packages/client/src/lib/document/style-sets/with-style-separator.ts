interface DocNode {
  type?: string | undefined;
  attrs?: Record<string, unknown> | undefined;
  marks?: Array<{ type?: string | undefined; attrs?: Record<string, unknown> }> | undefined;
  content?: DocNode[] | undefined;
  text?: string | undefined;
}

/**
 * Style separator (Word Ctrl+Alt+Enter): split the paragraph at a
 * character offset into two paragraphs joined by a hidden paragraph
 * mark — the first carries `styleSeparator: true` and renders on the
 * same visual line as the second, so e.g. a Heading run and body
 * text share one line with different styles. Marks are preserved on
 * both sides. Pure transform over Tiptap JSON.
 */
export function withStyleSeparator<T>(
  doc: T,
  blockIndex: number,
  offset: number,
  followingStyleId: string,
): T {
  const root = doc as DocNode;
  if (!root.content || blockIndex < 0 || blockIndex >= root.content.length) return doc;
  const block = root.content[blockIndex]!;
  if (block.type !== 'paragraph' && block.type !== 'heading') return doc;
  const before: DocNode[] = [];
  const after: DocNode[] = [];
  let remaining = Math.max(0, offset);
  for (const child of block.content ?? []) {
    const text = child.text ?? '';
    if (remaining >= text.length) {
      before.push(child);
      remaining -= text.length;
    } else if (remaining <= 0) {
      after.push(child);
    } else {
      before.push({ ...child, text: text.slice(0, remaining) });
      after.push({ ...child, text: text.slice(remaining) });
      remaining = 0;
    }
  }
  const first: DocNode = {
    ...block,
    attrs: { ...(block.attrs ?? {}), styleSeparator: true },
    content: before,
  };
  const second: DocNode = {
    type: 'paragraph',
    attrs: { styleId: followingStyleId },
    content: after,
  };
  return {
    ...root,
    content: [
      ...root.content.slice(0, blockIndex),
      first,
      second,
      ...root.content.slice(blockIndex + 1),
    ],
  } as T;
}
