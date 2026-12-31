import type { XmlNode } from '@dockflow/lib/pcb/eagle-import';

export const kid = (node: XmlNode | undefined, tag: string): XmlNode | undefined =>
  node?.children.find((child) => child.tag === tag);
