import { childLists } from './child-lists';
import { headOf } from './head-of';
import type { LibraryKind, LibraryScope, LibraryTableEntry } from './library-manager';
import { tableHead } from './library-manager-table-head';
import { parseSexpr } from './parse-sexpr';
import { scalarAt } from './scalar-at';

export function parseLibraryTable(
  text: string,
  kind: LibraryKind,
  scope: LibraryScope,
): LibraryTableEntry[] {
  const root = parseSexpr(text);
  if (headOf(root) !== tableHead(kind)) {
    throw new Error(`Expected (${tableHead(kind)} …) library table`);
  }
  return childLists(root, 'lib').map((lib) => {
    const field = (name: string) => {
      const node = childLists(lib, name)[0];
      return node ? (scalarAt(node, 1) ?? '') : '';
    };
    return {
      nickname: field('name'),
      uri: field('uri'),
      type: field('type') || 'KiCad',
      options: field('options'),
      description: field('descr'),
      visible: field('disabled') !== 'yes',
      kind,
      scope,
    };
  });
}
