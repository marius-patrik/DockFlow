import {
  FOOTPRINT_LIBRARY,
  type FootprintInstance,
  type Pad,
} from '@dockflow/lib/pcb/board/board-types';
import { num } from '@dockflow/lib/pcb/board/num';
import { childList } from '@dockflow/lib/pcb/child-list';
import { childLists } from '@dockflow/lib/pcb/child-lists';
import { scalarAt } from '@dockflow/lib/pcb/scalar-at';
import { newUuid } from '@dockflow/lib/pcb/schematic';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function parseFootprint(node: SList): FootprintInstance {
  const at = childList(node, 'at');
  const properties = new Map<string, string>();
  const propertyUuids: Record<string, string> = {};
  for (const property of childLists(node, 'property')) {
    const key = scalarAt(property, 1);
    const value = scalarAt(property, 2);
    if (key && value !== null) properties.set(key, value);
    const uuid = scalarAt(childList(property, 'uuid') ?? property, 1);
    if (key && uuid) propertyUuids[key] = uuid;
  }
  const pads: Pad[] = childLists(node, 'pad').map((pad) => {
    const padAt = childList(pad, 'at');
    const size = childList(pad, 'size');
    const layers = childList(pad, 'layers');
    const net = childList(pad, 'net');
    return {
      number: scalarAt(pad, 1) ?? '',
      type: scalarAt(pad, 2) === 'thru_hole' ? 'thru_hole' : 'smd',
      shape: (['rect', 'circle', 'oval', 'roundrect'].includes(scalarAt(pad, 3) ?? '')
        ? scalarAt(pad, 3)
        : 'rect') as Pad['shape'],
      x: num(padAt, 1),
      y: num(padAt, 2),
      width: num(size, 1) || 1,
      height: num(size, 2) || 1,
      ...(childList(pad, 'drill') ? { drill: num(childList(pad, 'drill'), 1) } : {}),
      layers: layers
        ? layers.items
            .slice(1)
            .map((n) => (n.kind === 'list' ? '' : n.value))
            .filter(Boolean)
        : ['F.Cu'],
      netId: num(net, 1),
      uuid: scalarAt(childList(pad, 'uuid') ?? pad, 1) ?? newUuid(),
    };
  });
  const template = FOOTPRINT_LIBRARY[scalarAt(node, 1) ?? ''];
  const fields: Record<string, string> = {};
  for (const [key, value] of properties)
    if (key !== 'Reference' && key !== 'Value') fields[key] = value;
  const attr = childList(node, 'attr');
  const attrHas = (name: string) =>
    attr?.items.some((n) => n.kind === 'atom' && n.value === name) ?? false;
  return {
    uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
    libId: scalarAt(node, 1) ?? '',
    reference: properties.get('Reference') ?? 'REF**',
    value: properties.get('Value') ?? '',
    x: num(at, 1),
    y: num(at, 2),
    angle: num(at, 3),
    layer: scalarAt(childList(node, 'layer') ?? node, 1) ?? 'F.Cu',
    locked: node.items.some((n) => n.kind === 'atom' && n.value === 'locked'),
    pads,
    courtyardWidth: template?.courtyard[0] ?? 4,
    courtyardHeight: template?.courtyard[1] ?? 4,
    ...(Object.keys(propertyUuids).length ? { propertyUuids } : {}),
    ...(scalarAt(childList(node, 'path') ?? node, 1)
      ? { symbolPath: scalarAt(childList(node, 'path') ?? node, 1) as string }
      : {}),
    ...(Object.keys(fields).length ? { fields } : {}),
    ...(attrHas('dnp') ? { dnp: true } : {}),
    ...(attrHas('exclude_from_bom') ? { excludeFromBom: true } : {}),
    ...(attrHas('exclude_from_pos_files') ? { excludeFromPos: true } : {}),
    ...(attrHas('exclude_from_sim') ? { excludeFromSim: true } : {}),
    ...(attrHas('board_only') ? { boardOnly: true } : {}),
  };
}
