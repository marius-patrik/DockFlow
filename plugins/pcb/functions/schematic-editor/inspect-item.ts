import type { Schematic } from '../schematic';
import type { InspectorRow } from './schematic-editor-types';

export function inspectItem(schematic: Schematic, uuid: string): InspectorRow[] {
  const placed = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  if (placed) {
    const row = (
      key: string,
      label: string,
      value: string | number | boolean,
      kind: InspectorRow['kind'] = 'text',
      options?: string[],
    ): InspectorRow => ({
      key,
      label,
      value: String(value),
      editable: true,
      kind,
      ...(options ? { options } : {}),
    });
    return [
      row('reference', 'Reference', placed.reference),
      row('value', 'Value', placed.value),
      row('footprint', 'Footprint', placed.footprint),
      row('datasheet', 'Datasheet', placed.datasheet ?? ''),
      row('libId', 'Library symbol', placed.libId),
      row('x', 'X (mm)', placed.x, 'number'),
      row('y', 'Y (mm)', placed.y, 'number'),
      row('angle', 'Angle (°)', placed.angle, 'number'),
      row('mirror', 'Mirror', placed.mirror ?? 'none', 'select', ['none', 'x', 'y']),
      row('unit', 'Unit', placed.unit ?? 1, 'number'),
      row('dnp', 'Do not populate', placed.dnp ?? false, 'boolean'),
      row('inBom', 'In BOM', placed.inBom ?? true, 'boolean'),
      row('onBoard', 'On board', placed.onBoard ?? true, 'boolean'),
      row('excludeFromSim', 'Exclude from simulation', placed.excludeFromSim ?? false, 'boolean'),
      ...(placed.fields ?? []).map((field) => row(`field:${field.name}`, field.name, field.value)),
    ];
  }
  const label = schematic.labels.find((entry) => entry.uuid === uuid);
  if (label)
    return [
      { key: 'text', label: 'Label', value: label.text, editable: true, kind: 'text' },
      { key: 'kind', label: 'Kind', value: label.kind, editable: false, kind: 'text' },
      { key: 'x', label: 'X (mm)', value: String(label.x), editable: true, kind: 'number' },
      { key: 'y', label: 'Y (mm)', value: String(label.y), editable: true, kind: 'number' },
    ];
  const wire = schematic.wires.find((entry) => entry.uuid === uuid);
  if (wire)
    return [
      {
        key: 'points',
        label: 'Points',
        value: wire.points.map(([x, y]) => `${x},${y}`).join(' → '),
        editable: false,
        kind: 'text',
      },
    ];
  return [];
}
