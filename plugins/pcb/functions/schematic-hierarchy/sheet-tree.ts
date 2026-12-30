import type { Schematic } from '../schematic';
import { fileUseCounts } from './file-use-counts';
import { fold } from './fold';
import type { SheetTreeNode } from './hierarchy-types';

/** Navigator tree for the whole hierarchy; search folds diacritics. */
export function sheetTree(root: Schematic, search = ''): SheetTreeNode {
  const counts = fileUseCounts(root);
  const build = (
    sheet: Schematic,
    path: string,
    name: string,
    file: string,
    page: string,
    depth: number,
    sheetUuid: string | null,
    ancestors: Set<string>,
  ): SheetTreeNode => ({
    path,
    name,
    file,
    page,
    depth,
    sheetUuid,
    pinCount: sheet.sheets.reduce((sum, instance) => sum + instance.pins.length, 0),
    labelCount: sheet.labels.length,
    symbolCount: sheet.symbols.length,
    reused: (counts.get(file) ?? 0) > 1,
    missing: false,
    children: sheet.sheets.map((instance) => {
      const sub = sheet.subsheets[instance.file];
      const childPath = path === '/' ? `/${instance.uuid}` : `${path}/${instance.uuid}`;
      if (!sub || ancestors.has(instance.file)) {
        return {
          path: childPath,
          name: instance.name,
          file: instance.file,
          page: instance.page ?? '',
          depth: depth + 1,
          sheetUuid: instance.uuid,
          pinCount: instance.pins.length,
          labelCount: 0,
          symbolCount: 0,
          reused: (counts.get(instance.file) ?? 0) > 1,
          missing: !sub,
          children: [],
        };
      }
      return build(
        sub,
        childPath,
        instance.name,
        instance.file,
        instance.page ?? '',
        depth + 1,
        instance.uuid,
        new Set([...ancestors, instance.file]),
      );
    }),
  });
  const tree = build(root, '/', 'Root', 'root.kicad_sch', '1', 0, null, new Set());
  const query = fold(search.trim());
  if (!query) return tree;
  const prune = (node: SheetTreeNode): SheetTreeNode | null => {
    const children = node.children
      .map(prune)
      .filter((child): child is SheetTreeNode => child !== null);
    if (fold(`${node.name} ${node.file}`).includes(query) || children.length) {
      return { ...node, children };
    }
    return null;
  };
  return prune(tree) ?? { ...tree, children: [] };
}
