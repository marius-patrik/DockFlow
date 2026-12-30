import { bgaRowLetter } from '../symbol-editor';
import type { EditorPad, PadArrayOptions } from './footprint-editor-types';
import { round } from './round';

export function padArrayPads(options: PadArrayOptions): EditorPad[] {
  const pads: EditorPad[] = [];
  const originX = options.originX ?? 0;
  const originY = options.originY ?? 0;
  const numberFor = (row: number, col: number, rows: number, cols: number): string => {
    switch (options.numbering) {
      case 'alphanumeric':
        return `${bgaRowLetter(row)}${col + 1}`;
      case 'column':
        return String(col * rows + row + 1);
      case 'serpentine':
        return String(row * cols + (row % 2 === 0 ? col : cols - 1 - col) + 1);
      default:
        return String(row * cols + col + 1);
    }
  };
  if (options.kind === 'circular') {
    const count = options.count ?? 8;
    const radius = options.radius ?? 5;
    for (let index = 0; index < count; index++) {
      const angle = ((options.startAngle ?? -90) + (index * 360) / count) * (Math.PI / 180);
      pads.push({
        ...options.template,
        number: String(index + 1),
        x: round(originX + Math.cos(angle) * radius),
        y: round(originY + Math.sin(angle) * radius),
        angle: round(((angle * 180) / Math.PI + 90) % 360),
      });
    }
    return pads;
  }
  const rows = options.kind === 'linear' ? 1 : (options.rows ?? 2);
  const cols = options.kind === 'linear' ? (options.count ?? 8) : (options.cols ?? 8);
  const pitchX = options.pitchX ?? 2.54;
  const pitchY = options.pitchY ?? 2.54;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      pads.push({
        ...options.template,
        number: numberFor(row, col, rows, cols),
        x: round(originX + (col - (cols - 1) / 2) * pitchX),
        y: round(originY + (row - (rows - 1) / 2) * pitchY),
      });
    }
  }
  return pads;
}
