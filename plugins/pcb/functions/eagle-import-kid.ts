import type { XmlNode } from './eagle-import';

export const kid = (node: XmlNode | undefined, tag: string): XmlNode | undefined =>
  node?.children.find((child) => child.tag === tag);
