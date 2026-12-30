/**
 * Pad table TSV bulk edit (slice 13, .agents/requirements/kicad-editor.md §4).
 * Re-exported from footprint-editor.
 */
import {
  type EditableFootprint,
  type EditorPad,
  PAD_SHAPES,
  PAD_TYPES,
  type PadShape,
  type PadType,
} from './footprint-editor';

export function applyPadTable(footprint: EditableFootprint, tsv: string): EditableFootprint {
  const lines = tsv
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const body = lines[0]?.startsWith('number') ? lines.slice(1) : lines;
  const existing = new Map(footprint.pads.map((pad) => [pad.number, pad]));
  const pads: EditorPad[] = body.map((line) => {
    const [number = '', type, shape, x, y, angle, width, height, drill, layers] = line.split('\t');
    const prior = existing.get(number);
    const drillOval = drill?.includes('x')
      ? (drill.split('x').map(Number) as [number, number])
      : undefined;
    return {
      ...prior,
      number,
      type: (PAD_TYPES as readonly string[]).includes(type ?? '')
        ? (type as PadType)
        : (prior?.type ?? 'smd'),
      shape: (PAD_SHAPES as readonly string[]).includes(shape ?? '')
        ? (shape as PadShape)
        : (prior?.shape ?? 'rect'),
      x: Number(x) || 0,
      y: Number(y) || 0,
      angle: Number(angle) || 0,
      width: Number(width) || prior?.width || 1,
      height: Number(height) || prior?.height || 1,
      ...(drillOval && drillOval.every(Number.isFinite)
        ? { drillOval, drill: undefined }
        : Number(drill)
          ? { drill: Number(drill), drillOval: undefined }
          : { drill: undefined, drillOval: undefined }),
      layers: layers?.trim() ? layers.trim().split(/\s+/) : (prior?.layers ?? ['F.Cu']),
    };
  });
  return { ...footprint, pads };
}
export { padTableTsv } from './pad-table-tsv';
