import { compileNets, type Schematic } from '../schematic';
import { fold } from './fold';
import type { FindHit } from './schematic-editor-types';

export function findInSchematic(schematic: Schematic, query: string): FindHit[] {
  const needle = fold(query.trim());
  if (!needle) return [];
  const hits: FindHit[] = [];
  const consider = (
    uuid: string,
    kind: FindHit['kind'],
    label: string,
    field: string,
    value: string,
    x: number,
    y: number,
  ) => {
    const folded = fold(value);
    const index = folded.indexOf(needle);
    if (index < 0) return;
    const score = folded === needle ? 0 : index === 0 ? 1 : 2;
    hits.push({ uuid, kind, label, matchedField: field, matchedValue: value, x, y, score });
  };
  for (const placed of schematic.symbols) {
    const label = `${placed.reference} ${placed.value}`.trim();
    consider(placed.uuid, 'symbol', label, 'Reference', placed.reference, placed.x, placed.y);
    consider(placed.uuid, 'symbol', label, 'Value', placed.value, placed.x, placed.y);
    consider(placed.uuid, 'symbol', label, 'Footprint', placed.footprint, placed.x, placed.y);
    if (placed.datasheet)
      consider(placed.uuid, 'symbol', label, 'Datasheet', placed.datasheet, placed.x, placed.y);
    for (const field of placed.fields ?? [])
      consider(placed.uuid, 'symbol', label, field.name, field.value, placed.x, placed.y);
  }
  for (const label of schematic.labels)
    consider(label.uuid, 'label', label.text, 'Label', label.text, label.x, label.y);
  for (const net of compileNets(schematic)) {
    const anchor = schematic.labels.find((label) => net.labels.includes(label.text));
    consider(
      anchor?.uuid ?? net.name,
      'net',
      net.name,
      'Net',
      net.name,
      anchor?.x ?? 0,
      anchor?.y ?? 0,
    );
  }
  const best = new Map<string, FindHit>();
  for (const hit of hits) {
    const key = `${hit.kind}:${hit.uuid}`;
    const existing = best.get(key);
    if (!existing || hit.score < existing.score) best.set(key, hit);
  }
  return [...best.values()].sort((a, b) => a.score - b.score || a.label.localeCompare(b.label));
}
