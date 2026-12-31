import { childList } from '@dockflow/lib/pcb/child-list';
import { childLists } from '@dockflow/lib/pcb/child-lists';
import { scalarAt } from '@dockflow/lib/pcb/scalar-at';
import { newUuid } from '@dockflow/lib/pcb/schematic/new-uuid';
import {
  LABEL_SHAPES,
  type LabelShape,
  type SheetInstance,
  type SheetPin,
  type SymbolField,
} from '@dockflow/lib/pcb/schematic/schematic-types';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function parseSheet(node: SList): SheetInstance {
  const at = childList(node, 'at');
  const size = childList(node, 'size');
  const properties = new Map<string, string>();
  const fields: SymbolField[] = [];
  for (const property of childLists(node, 'property')) {
    const key = scalarAt(property, 1);
    const value = scalarAt(property, 2);
    if (!key || value === null) continue;
    properties.set(key, value);
    if (key !== 'Sheetname' && key !== 'Sheetfile') {
      fields.push({ name: key, value, visible: true });
    }
  }
  const pins: SheetPin[] = childLists(node, 'pin').map((pin) => {
    const pinAt = childList(pin, 'at');
    const shape = scalarAt(pin, 2);
    return {
      uuid: scalarAt(childList(pin, 'uuid') ?? pin, 1) ?? newUuid(),
      name: scalarAt(pin, 1) ?? '',
      shape: (shape && LABEL_SHAPES.has(shape) ? shape : 'bidirectional') as LabelShape,
      x: Number(pinAt && scalarAt(pinAt, 1)) || 0,
      y: Number(pinAt && scalarAt(pinAt, 2)) || 0,
    };
  });
  const instances = childList(node, 'instances');
  const project = instances ? childList(instances, 'project') : undefined;
  const path = project ? childList(project, 'path') : undefined;
  const page = path ? scalarAt(childList(path, 'page') ?? path, 1) : null;
  return {
    uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
    name: properties.get('Sheetname') ?? 'Sheet',
    file: properties.get('Sheetfile') ?? 'sheet.kicad_sch',
    x: Number(at && scalarAt(at, 1)) || 0,
    y: Number(at && scalarAt(at, 2)) || 0,
    width: Number(size && scalarAt(size, 1)) || 50.8,
    height: Number(size && scalarAt(size, 2)) || 25.4,
    ...(page ? { page } : {}),
    ...(fields.length ? { fields } : {}),
    pins,
  };
}
