import { placedPins, type Schematic } from '../schematic';
import { onSegment } from './on-segment';
import { pointKey } from './point-key';
import type { NetHighlight } from './schematic-view';

/**
 * Items on the net at a point (or named net): flood over wire geometry
 * from the seed point, collecting touching wires/labels/junctions and
 * symbols with a pin on the net. Named nets seed from their labels.
 */
export function netHighlight(
  schematic: Schematic,
  seed: { x: number; y: number } | { netName: string },
): NetHighlight {
  const empty: NetHighlight = {
    netName: null,
    symbolUuids: [],
    wireUuids: [],
    labelUuids: [],
    junctionUuids: [],
  };
  const seeds: Array<[number, number]> = [];
  if ('netName' in seed) {
    for (const label of schematic.labels)
      if (label.text === seed.netName) seeds.push([label.x, label.y]);
    for (const placed of schematic.symbols)
      if (placed.libId.startsWith('power:') && placed.value === seed.netName)
        for (const pin of placedPins(schematic, placed)) seeds.push([pin.x, pin.y]);
    if (seeds.length === 0) return empty;
  } else seeds.push([seed.x, seed.y]);

  const wireUuids = new Set<string>();
  const reached = new Set<string>(seeds.map(([x, y]) => pointKey(x, y)));
  let changed = true;
  while (changed) {
    changed = false;
    for (const wire of schematic.wires) {
      if (wireUuids.has(wire.uuid)) continue;
      const touches = wire.points.some(
        (point, index) =>
          reached.has(pointKey(point[0], point[1])) ||
          [...reached].some((key) => {
            const [rx, ry] = key.split(',').map((part) => Number(part) / 1000) as [number, number];
            return (
              index > 0 && onSegment(rx, ry, wire.points[index - 1] as [number, number], point)
            );
          }),
      );
      if (touches) {
        wireUuids.add(wire.uuid);
        for (const point of wire.points) reached.add(pointKey(point[0], point[1]));
        changed = true;
      }
    }
  }
  const onNet = (x: number, y: number) =>
    reached.has(pointKey(x, y)) ||
    schematic.wires.some(
      (wire) =>
        wireUuids.has(wire.uuid) &&
        wire.points.some(
          (point, index) =>
            index > 0 && onSegment(x, y, wire.points[index - 1] as [number, number], point),
        ),
    );
  const labelUuids = schematic.labels
    .filter((label) => onNet(label.x, label.y))
    .map((label) => label.uuid);
  const junctionUuids = schematic.junctions
    .filter((junction) => onNet(junction.x, junction.y))
    .map((junction) => junction.uuid);
  const symbolUuids = schematic.symbols
    .filter((placed) => placedPins(schematic, placed).some((pin) => onNet(pin.x, pin.y)))
    .map((placed) => placed.uuid);
  const netName =
    schematic.labels.find((label) => labelUuids.includes(label.uuid))?.text ??
    ('netName' in seed ? seed.netName : null);
  if (wireUuids.size === 0 && labelUuids.length === 0 && symbolUuids.length === 0) return empty;
  return {
    netName,
    symbolUuids,
    wireUuids: [...wireUuids],
    labelUuids,
    junctionUuids,
  };
}
