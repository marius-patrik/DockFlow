import type { EditorPad } from './footprint-editor-types';
import { smdPad } from './smd-pad';

/** Quad pads (QFP/QFN numbering counter-clockwise from left-top). */
export function quadPads(options: {
  pinCount: number;
  pitch: number;
  span: number;
  padWidth: number;
  padLength: number;
}): EditorPad[] {
  const perSide = Math.max(1, Math.floor(options.pinCount / 4));
  const pads: EditorPad[] = [];
  let number = 1;
  const offsets = Array.from(
    { length: perSide },
    (_, index) => (index - (perSide - 1) / 2) * options.pitch,
  );
  // Left side top→bottom, bottom left→right, right bottom→top, top right→left.
  for (const offset of offsets) {
    pads.push(
      smdPad(String(number++), -options.span / 2, offset, options.padLength, options.padWidth),
    );
  }
  for (const offset of offsets) {
    pads.push(
      smdPad(String(number++), offset, options.span / 2, options.padWidth, options.padLength),
    );
  }
  for (const offset of [...offsets].reverse()) {
    pads.push(
      smdPad(String(number++), options.span / 2, offset, options.padLength, options.padWidth),
    );
  }
  for (const offset of [...offsets].reverse()) {
    pads.push(
      smdPad(String(number++), offset, -options.span / 2, options.padWidth, options.padLength),
    );
  }
  return pads;
}
