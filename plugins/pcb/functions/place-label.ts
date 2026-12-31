import { expandBusMembers, newUuid, type Schematic, type SchematicLabel } from './schematic';
import type { PlaceLabelInput, Point } from './schematic-wiring';
import { pointOnSegment } from './schematic-wiring-point-on-segment';

/** Place a local/global/hierarchical label with text properties. */
export function placeLabel(
  schematic: Schematic,
  input: PlaceLabelInput,
): { schematic: Schematic; label: SchematicLabel } {
  const text = input.text.trim();
  if (!text) throw new Error('A label needs text');
  if (!expandBusMembers(text, schematic.busAliases)) {
    throw new Error(`Invalid label syntax: ${text}`);
  }
  let angle = input.angle;
  if (angle === undefined && input.autoplace) {
    for (const wire of schematic.wires) {
      for (let i = 1; i < wire.points.length; i++) {
        const a = wire.points[i - 1] as Point;
        const b = wire.points[i] as Point;
        if (pointOnSegment([input.x, input.y], a, b)) {
          angle = Math.round((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI);
        }
      }
    }
  }
  const label: SchematicLabel = {
    uuid: newUuid(),
    text,
    x: input.x,
    y: input.y,
    kind: input.kind ?? 'label',
    ...(input.shape ? { shape: input.shape } : {}),
    ...(angle ? { angle } : {}),
    ...(input.justify ? { justify: input.justify } : {}),
    ...(input.fontSize ? { fontSize: input.fontSize } : {}),
    ...(input.bold ? { bold: true } : {}),
    ...(input.italic ? { italic: true } : {}),
    ...(input.color ? { color: input.color } : {}),
  };
  return { label, schematic: { ...schematic, labels: [...schematic.labels, label] } };
}
