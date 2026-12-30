import { placedPins, type Schematic } from './schematic';
import type { DragResult } from './schematic-clipboard';
import { elbowForSegment } from './schematic-clipboard-elbow-for-segment';
import { samePoint } from './schematic-clipboard-same-point';
import { moveSelection } from './schematic-editor';

const pointKey = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;

/** Stretch one wire: anchored points follow the delta, elbows keep runs orthogonal. */
function stretchWirePoints(
  original: Array<[number, number]>,
  onAnchor: (x: number, y: number) => boolean,
  dx: number,
  dy: number,
): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  original.forEach(([x, y], index) => {
    const anchored = onAnchor(x, y);
    const point: [number, number] = anchored ? [x + dx, y + dy] : [x, y];
    if (index > 0) {
      const [px, py] = original[index - 1] as [number, number];
      const prev = points[points.length - 1] as [number, number];
      if (anchored !== onAnchor(px, py)) {
        const elbow = elbowForSegment(px, py, x, y, prev, point, anchored);
        if (elbow && !samePoint(elbow, prev) && !samePoint(elbow, point)) points.push(elbow);
      }
    }
    if (points.length === 0 || !samePoint(points[points.length - 1] as [number, number], point))
      points.push(point);
  });
  return points;
}

/**
 * Move a selection and stretch unselected wires touching moved anchors
 * (selected symbol pins, selected wire points, selected
 * label/junction/no-connect positions). An elbow is inserted wherever
 * a stretched segment would leave its original horizontal/vertical
 * run; unselected junctions/labels/no-connects on a moved anchor
 * follow it. Unselected symbols stay put — their wires stretch.
 */
export function dragSelection(
  schematic: Schematic,
  uuids: string[],
  dx: number,
  dy: number,
): DragResult {
  const empty: DragResult = {
    schematic,
    stretchedWireUuids: [],
    followed: { junctions: 0, labels: 0, noConnects: 0 },
  };
  if ((dx === 0 && dy === 0) || uuids.length === 0) return empty;
  const ids = new Set(uuids);
  const anchors = new Set<string>();
  for (const placed of schematic.symbols)
    if (ids.has(placed.uuid))
      for (const pin of placedPins(schematic, placed)) anchors.add(pointKey(pin.x, pin.y));
  for (const wire of schematic.wires)
    if (ids.has(wire.uuid)) for (const [x, y] of wire.points) anchors.add(pointKey(x, y));
  for (const item of [...schematic.labels, ...schematic.junctions, ...schematic.noConnects])
    if (ids.has(item.uuid)) anchors.add(pointKey(item.x, item.y));
  const anchorSegments: Array<[[number, number], [number, number]]> = [];
  for (const wire of schematic.wires)
    if (ids.has(wire.uuid))
      for (let index = 1; index < wire.points.length; index++)
        anchorSegments.push([
          wire.points[index - 1] as [number, number],
          wire.points[index] as [number, number],
        ]);
  const onAnchor = (x: number, y: number) =>
    anchors.has(pointKey(x, y)) ||
    anchorSegments.some(([[ax, ay], [bx, by]]) => {
      const cross = (x - ax) * (by - ay) - (y - ay) * (bx - ax);
      return (
        Math.abs(cross) <= 0.001 &&
        x >= Math.min(ax, bx) - 0.001 &&
        x <= Math.max(ax, bx) + 0.001 &&
        y >= Math.min(ay, by) - 0.001 &&
        y <= Math.max(ay, by) + 0.001
      );
    });

  const moved = moveSelection(schematic, uuids, dx, dy);
  const stretchedWireUuids: string[] = [];
  const wires = moved.wires.map((wire) => {
    if (ids.has(wire.uuid)) return wire;
    const original = schematic.wires.find((entry) => entry.uuid === wire.uuid) ?? wire;
    if (!original.points.some(([x, y]) => onAnchor(x, y))) return wire;
    stretchedWireUuids.push(wire.uuid);
    return { ...wire, points: stretchWirePoints(original.points, onAnchor, dx, dy) };
  });

  let followedJunctions = 0;
  let followedLabels = 0;
  let followedNoConnects = 0;
  const junctions = moved.junctions.map((junction) => {
    if (ids.has(junction.uuid) || !onAnchor(junction.x, junction.y)) return junction;
    followedJunctions += 1;
    return { ...junction, x: junction.x + dx, y: junction.y + dy };
  });
  const labels = moved.labels.map((label) => {
    if (ids.has(label.uuid) || !onAnchor(label.x, label.y)) return label;
    followedLabels += 1;
    return { ...label, x: label.x + dx, y: label.y + dy };
  });
  const noConnects = moved.noConnects.map((nc) => {
    if (ids.has(nc.uuid) || !onAnchor(nc.x, nc.y)) return nc;
    followedNoConnects += 1;
    return { ...nc, x: nc.x + dx, y: nc.y + dy };
  });

  return {
    schematic: { ...moved, wires, junctions, labels, noConnects },
    stretchedWireUuids,
    followed: {
      junctions: followedJunctions,
      labels: followedLabels,
      noConnects: followedNoConnects,
    },
  };
}
