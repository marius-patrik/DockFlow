import type { EditorPad } from './footprint-editor-types';

/** Dual-row pads (SOIC/DIP numbering: left top-down, right bottom-up). */
export function dualRowPads(options: {
  pinCount: number;
  pitch: number;
  rowSpacing: number;
  make: (number: string, x: number, y: number) => EditorPad;
}): EditorPad[] {
  const perSide = Math.ceil(options.pinCount / 2);
  const pads: EditorPad[] = [];
  for (let index = 0; index < perSide; index++) {
    const y = (index - (perSide - 1) / 2) * options.pitch;
    pads.push(options.make(String(index + 1), -options.rowSpacing / 2, y));
    const rightNumber = options.pinCount - index;
    if (rightNumber > perSide) {
      pads.push(options.make(String(rightNumber), options.rowSpacing / 2, y));
    }
  }
  return pads.sort((a, b) => Number(a.number) - Number(b.number));
}
