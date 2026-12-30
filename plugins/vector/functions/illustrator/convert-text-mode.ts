import type { TextNode } from './model';

export function convertTextMode(node: TextNode, mode: 'point' | 'area'): TextNode {
  if (mode === 'area')
    return {
      ...node,
      mode,
      width: node.width ?? 300,
      height: node.height ?? 200,
      glyphSubpaths: undefined,
    };
  return { ...node, mode, glyphSubpaths: undefined };
}
