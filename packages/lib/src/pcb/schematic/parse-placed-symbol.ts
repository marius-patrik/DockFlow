import { childList } from '@dockflow/lib/pcb/child-list';
import { childLists } from '@dockflow/lib/pcb/child-lists';
import { scalarAt } from '@dockflow/lib/pcb/scalar-at';
import { newUuid } from '@dockflow/lib/pcb/schematic/new-uuid';
import {
  type PlacedSymbol,
  STANDARD_FIELDS,
  type SymbolField,
} from '@dockflow/lib/pcb/schematic/schematic-types';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function parsePlacedSymbol(node: SList): PlacedSymbol {
  const at = childList(node, 'at');
  const properties = new Map<string, string>();
  const fields: SymbolField[] = [];
  for (const property of childLists(node, 'property')) {
    const key = scalarAt(property, 1);
    const value = scalarAt(property, 2);
    if (!key || value === null) continue;
    properties.set(key, value);
    if (!STANDARD_FIELDS.has(key)) {
      const effects = childList(property, 'effects');
      const hide = effects ? childList(effects, 'hide') : undefined;
      fields.push({ name: key, value, visible: scalarAt(hide ?? property, 1) !== 'yes' });
    }
  }
  const mirror = scalarAt(childList(node, 'mirror') ?? node, 1);
  const flag = (head: string): boolean | undefined => {
    const child = childList(node, head);
    if (!child) return undefined;
    return scalarAt(child, 1) === 'yes';
  };
  const unit = Number(scalarAt(childList(node, 'unit') ?? node, 1));
  // KiCad 9 writes (convert N); newer files write (body_style N).
  const bodyStyle = Number(
    scalarAt(childList(node, 'body_style') ?? childList(node, 'convert') ?? node, 1),
  );
  const datasheet = properties.get('Datasheet');
  const pinSwapText = scalarAt(childList(node, 'dockflow_pin_swaps') ?? node, 1);
  const pinSwaps: Record<string, string> = {};
  if (pinSwapText) {
    for (const pair of pinSwapText.split(',')) {
      const [from, to] = pair.split('=').map((part) => part.trim());
      if (from && to && from !== to) pinSwaps[from] = to;
    }
  }
  return {
    uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
    libId: scalarAt(childList(node, 'lib_id') ?? node, 1) ?? '',
    reference: properties.get('Reference') ?? '?',
    value: properties.get('Value') ?? '',
    footprint: properties.get('Footprint') ?? '',
    x: Number(at && scalarAt(at, 1)) || 0,
    y: Number(at && scalarAt(at, 2)) || 0,
    angle: Number(at && scalarAt(at, 3)) || 0,
    ...(mirror === 'x' || mirror === 'y' ? { mirror } : {}),
    ...(datasheet && datasheet !== '~' ? { datasheet } : {}),
    ...(fields.length ? { fields } : {}),
    ...(unit > 1 ? { unit } : {}),
    ...(bodyStyle === 2 ? { bodyStyle: 2 as const } : {}),
    ...(flag('dnp') ? { dnp: true } : {}),
    ...(flag('in_bom') === false ? { inBom: false } : {}),
    ...(flag('on_board') === false ? { onBoard: false } : {}),
    ...(flag('exclude_from_sim') ? { excludeFromSim: true } : {}),
    ...(Object.keys(pinSwaps).length ? { pinSwaps } : {}),
  };
}
