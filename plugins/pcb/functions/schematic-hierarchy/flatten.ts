import type { Schematic, SheetInstance } from '../schematic';
import type { FlatSheet } from './hierarchy-types';

export function flatten(root: Schematic): FlatSheet[] {
  const out: FlatSheet[] = [];
  const walk = (
    sheet: Schematic,
    path: string,
    name: string,
    file: string,
    page: string,
    parentPath: string | null,
    instance: SheetInstance | null,
    ancestors: Set<string>,
  ) => {
    out.push({ path, name, file, page, sheet, parentPath, instance });
    for (const child of sheet.sheets) {
      const sub = sheet.subsheets[child.file];
      if (!sub || ancestors.has(child.file)) continue;
      walk(
        sub,
        path === '/' ? `/${child.uuid}` : `${path}/${child.uuid}`,
        child.name,
        child.file,
        child.page ?? '',
        path,
        child,
        new Set([...ancestors, child.file]),
      );
    }
  };
  walk(root, '/', 'Root', 'root.kicad_sch', '1', null, null, new Set());
  return out;
}
