interface DocNode {
  type?: string | undefined;
  attrs?: Record<string, unknown> | undefined;
  marks?: Array<{ type?: string | undefined; attrs?: Record<string, unknown> }> | undefined;
  content?: DocNode[] | undefined;
  text?: string | undefined;
}

/**
 * Clear style, keep direct formatting: paragraphs return to Normal
 * (headings become paragraphs), character styles are removed, and
 * every direct paragraph attribute / character mark stays exactly
 * as it was. Pure transform over Tiptap JSON.
 */
export function clearStyleKeepingDirect<T>(doc: T): T {
  const walk = (node: DocNode): DocNode => {
    const out: DocNode = { ...node };
    if (node.type === 'paragraph' || node.type === 'heading') {
      out.type = 'paragraph';
      const { level: _level, ...attrs } = node.attrs ?? {};
      out.attrs = { ...attrs, styleId: 'normal' };
    }
    if (node.marks) {
      const marks = node.marks.filter((mark) => mark.type !== 'characterStyle');
      if (marks.length) out.marks = marks;
      else delete out.marks;
    }
    if (node.content) out.content = node.content.map(walk);
    return out;
  };
  return walk(doc as DocNode) as T;
}
