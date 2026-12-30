import type { SExpr } from './sexpr';

/** Canonical one-line form: whitespace-insensitive, order-preserving. */
export function canonicalSexpr(node: SExpr): string {
  if (node.kind !== 'list') return node.kind === 'string' ? JSON.stringify(node.value) : node.value;
  return `(${node.items.map(canonicalSexpr).join(' ')})`;
}
