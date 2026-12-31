import type { XmlNode } from '@dockflow/lib/pcb/eagle-import';

export const kids = (node: XmlNode | undefined, tag: string): XmlNode[] =>
  node?.children.filter((child) => child.tag === tag) ?? [];
