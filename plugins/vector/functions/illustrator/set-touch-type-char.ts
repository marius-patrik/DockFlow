import type { TextNode, TouchTypeChar } from './model';

// --- Touch Type / selection ranges ---------------------------------------------
export function setTouchTypeChar(
  node: TextNode,
  index: number,
  patch: Partial<TouchTypeChar>,
): TextNode {
  const list = [...(node.touchType ?? [])];
  const at = list.findIndex((c) => c.index === index);
  const base: TouchTypeChar = { index, dx: 0, dy: 0, scaleX: 100, scaleY: 100, rotation: 0 };
  const existing = list[at];
  if (at >= 0 && existing) list[at] = { ...existing, ...patch, index };
  else list.push({ ...base, ...patch, index });
  return { ...node, touchType: list, glyphSubpaths: undefined };
}
