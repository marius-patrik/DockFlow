import { canonicalSexpr } from './canonical-sexpr';
import { headOf } from './head-of';
import type { SemanticDiff } from './round-trip';
import { parseDocument } from './round-trip-parse-document';
import { scalarAt } from './scalar-at';
import type { SExpr, SList } from './sexpr';

const nodeKey = (node: SExpr, index: number): string => {
  const head = headOf(node) ?? `item${index}`;
  if (node.kind === 'list') {
    const uuid = node.items.find(
      (item): item is SList => item.kind === 'list' && headOf(item) === 'uuid',
    );
    if (uuid) return `${head}:${scalarAt(uuid, 1) ?? ''}`;
    const first = scalarAt(node, 1);
    if (first && ['net', 'footprint', 'symbol', 'property', 'label'].includes(head)) {
      return `${head}:${first}`;
    }
    // Singleton headers match by head alone, so reordering is not a diff.
    if (
      [
        'version',
        'generator',
        'generator_version',
        'uuid',
        'paper',
        'general',
        'layers',
        'setup',
        'lib_symbols',
        'sheet_instances',
        'embedded_fonts',
        'title_block',
      ].includes(head)
    ) {
      return head;
    }
  }
  return `${head}#${index}`;
};

export function semanticDiff(beforeText: string, afterText: string): SemanticDiff {
  const index = (text: string) => {
    const root = parseDocument(text);
    const map = new Map<string, string>();
    root.items.slice(1).forEach((node, i) => {
      map.set(nodeKey(node, i), canonicalSexpr(node));
    });
    return map;
  };
  const before = index(beforeText);
  const after = index(afterText);
  const added = [...after.keys()].filter((key) => !before.has(key));
  const removed = [...before.keys()].filter((key) => !after.has(key));
  const changed = [...before.keys()]
    .filter((key) => after.has(key) && after.get(key) !== before.get(key))
    .map((key) => ({
      key,
      before: (before.get(key) ?? '').slice(0, 200),
      after: (after.get(key) ?? '').slice(0, 200),
    }));
  return {
    identical: !added.length && !removed.length && !changed.length,
    added,
    removed,
    changed,
  };
}
