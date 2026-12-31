import type { SExpr } from '@dockflow/lib/pcb/sexpr';

function escapeString(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n');
}

/**
 * Serialise in KiCad's formatting style: short scalar lists stay on one
 * line, structural lists indent one tab per level, so git diffs stay small.
 */
export function serializeSexpr(node: SExpr, depth = 0): string {
  if (node.kind === 'atom') return node.value;
  if (node.kind === 'string') return `"${escapeString(node.value)}"`;
  const flat = node.items.every((item) => item.kind !== 'list');
  if (flat || node.items.length === 0) {
    return `(${node.items.map((item) => serializeSexpr(item, depth)).join(' ')})`;
  }
  const indent = '\t'.repeat(depth + 1);
  const parts = node.items.map((item, index) => {
    const rendered = serializeSexpr(item, depth + 1);
    if (index === 0) return rendered;
    return item.kind === 'list' ? `\n${indent}${rendered}` : ` ${rendered}`;
  });
  return `(${parts.join('')}\n${'\t'.repeat(depth)})`;
}
