import { placedPins, type Schematic, type Wire } from './schematic';
import type { CleanupReport } from './schematic-design-blocks';

const keyOf = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;

function onSegment(px: number, py: number, [ax, ay]: [number, number], [bx, by]: [number, number]) {
  const cross = (px - ax) * (by - ay) - (py - ay) * (bx - ax);
  if (Math.abs(cross) > 0.001) return false;
  return (
    px >= Math.min(ax, bx) - 0.001 &&
    px <= Math.max(ax, bx) + 0.001 &&
    py >= Math.min(ay, by) - 0.001 &&
    py <= Math.max(ay, by) + 0.001
  );
}

export function cleanupSchematic(
  schematic: Schematic,
  options: { dryRun?: boolean } = {},
): { schematic: Schematic; report: CleanupReport } {
  const pinPoints = new Set<string>();
  for (const placed of schematic.symbols)
    for (const pin of placedPins(schematic, placed)) pinPoints.add(keyOf(pin.x, pin.y));
  const labelPoints = new Set(schematic.labels.map((label) => keyOf(label.x, label.y)));
  const junctionPoints = new Set(schematic.junctions.map((j) => keyOf(j.x, j.y)));
  const endpointConnected = (wire: Wire, [x, y]: [number, number]) => {
    const key = keyOf(x, y);
    if (pinPoints.has(key) || labelPoints.has(key) || junctionPoints.has(key)) return true;
    return schematic.wires.some(
      (other) =>
        other.uuid !== wire.uuid &&
        other.points.some(
          (point, index) =>
            keyOf(point[0], point[1]) === key ||
            (index > 0 && onSegment(x, y, other.points[index - 1] as [number, number], point)),
        ),
    );
  };
  const removedWires = schematic.wires
    .filter(
      (wire) =>
        wire.kind !== 'bus' &&
        wire.points.length >= 2 &&
        !endpointConnected(wire, wire.points[0] as [number, number]) &&
        !endpointConnected(wire, wire.points[wire.points.length - 1] as [number, number]),
    )
    .map((wire) => wire.uuid);
  const keptWires = schematic.wires.filter((wire) => !removedWires.includes(wire.uuid));
  const labelNameCounts = new Map<string, number>();
  for (const label of schematic.labels)
    labelNameCounts.set(label.text, (labelNameCounts.get(label.text) ?? 0) + 1);
  const removedLabels = schematic.labels
    .filter((label) => {
      if (label.kind !== 'label') return false;
      if ((labelNameCounts.get(label.text) ?? 0) > 1) return false;
      if (pinPoints.has(keyOf(label.x, label.y))) return false;
      return !keptWires.some((wire) =>
        wire.points.some(
          (point, index) =>
            index > 0 &&
            onSegment(label.x, label.y, wire.points[index - 1] as [number, number], point),
        ),
      );
    })
    .map((label) => label.uuid);
  const wirePointKeys = new Set(keptWires.flatMap((w) => w.points.map(([x, y]) => keyOf(x, y))));
  const keptJunctions = schematic.junctions.filter((j) => wirePointKeys.has(keyOf(j.x, j.y)));
  const keptNoConnects = schematic.noConnects.filter((n) => pinPoints.has(keyOf(n.x, n.y)));
  const usedLibIds = new Set(schematic.symbols.map((symbol) => symbol.libId));
  const removedEmbeddedSymbols = schematic.embeddedSymbols
    .filter((def) => !usedLibIds.has(def.libId))
    .map((def) => def.libId);
  const report: CleanupReport = {
    removedWires,
    removedLabels,
    removedJunctions: schematic.junctions.length - keptJunctions.length,
    removedNoConnects: schematic.noConnects.length - keptNoConnects.length,
    removedEmbeddedSymbols,
  };
  if (options.dryRun) return { schematic, report };
  return {
    schematic: {
      ...schematic,
      wires: keptWires,
      labels: schematic.labels.filter((label) => !removedLabels.includes(label.uuid)),
      junctions: keptJunctions,
      noConnects: keptNoConnects,
      embeddedSymbols: schematic.embeddedSymbols.filter((def) => usedLibIds.has(def.libId)),
    },
    report,
  };
}
