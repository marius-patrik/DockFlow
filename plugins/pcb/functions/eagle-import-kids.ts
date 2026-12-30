import type { XmlNode } from './eagle-import';

export const kids = (node: XmlNode | undefined, tag: string): XmlNode[] =>
  node?.children.filter((child) => child.tag === tag) ?? [];
