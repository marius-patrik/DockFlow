interface DocNode {
  type?: string | undefined;
  attrs?: Record<string, unknown> | undefined;
  marks?: Array<{ type?: string | undefined; attrs?: Record<string, unknown> }> | undefined;
  content?: DocNode[] | undefined;
  text?: string | undefined;
}

const KEPT_MARKS = new Set(['characterStyle', 'link']);

/**
 * Clear direct formatting (Word Ctrl+Space / Clear Formatting's
 * direct half): style ids and character styles stay, every direct
 * paragraph attribute and direct character mark is dropped.
 * Pure transform over Tiptap JSON; returns a new document.
 */
export function clearDirectFormatting<T>(doc: T): T {
  const walk = (node: DocNode): DocNode => {
    const out: DocNode = { ...node };
    if (node.type === 'paragraph' || node.type === 'heading') {
      const attrs: Record<string, unknown> = {};
      if (node.attrs?.styleId !== undefined) attrs.styleId = node.attrs.styleId;
      if (node.type === 'heading' && node.attrs?.level !== undefined) {
        attrs.level = node.attrs.level;
      }
      if (node.attrs?.styleSeparator) attrs.styleSeparator = true;
      out.attrs = attrs;
    }
    if (node.marks) {
      const marks = node.marks.filter((mark) => KEPT_MARKS.has(mark.type ?? ''));
      if (marks.length) out.marks = marks;
      else delete out.marks;
    }
    if (node.content) out.content = node.content.map(walk);
    return out;
  };
  return walk(doc as DocNode) as T;
}
