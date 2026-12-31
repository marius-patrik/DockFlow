import type { DocNode } from './printing';

/** Styles actually used in the document (headings + style attrs). */
export function extractPrintStyles(doc: unknown): Array<{ name: string; kind: string }> {
  const found = new Map<string, string>();
  const walk = (node: DocNode) => {
    if (node.type === 'heading') {
      const level = typeof node.attrs?.level === 'number' ? node.attrs.level : 1;
      found.set(`Heading ${level}`, 'paragraph');
    }
    const style = node.attrs?.styleName ?? node.attrs?.paragraphStyle;
    if (typeof style === 'string' && style) found.set(style, 'paragraph');
    for (const mark of node.marks ?? []) {
      const markStyle = mark.attrs?.styleName ?? mark.attrs?.characterStyle;
      if (typeof markStyle === 'string' && markStyle) found.set(markStyle, 'character');
    }
    for (const child of node.content ?? []) walk(child);
  };
  walk((doc ?? { type: 'doc', content: [] }) as DocNode);
  if (!found.has('Normal')) found.set('Normal', 'paragraph');
  return [...found.entries()].map(([name, kind]) => ({ name, kind }));
}
