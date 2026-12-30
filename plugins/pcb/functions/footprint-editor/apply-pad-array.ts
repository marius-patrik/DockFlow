import type { EditableFootprint, PadArrayOptions } from './footprint-editor-types';
import { generateCourtyard } from './generate-courtyard';
import { padArrayPads } from './pad-array-pads';

export function applyPadArray(
  footprint: EditableFootprint,
  options: PadArrayOptions,
): EditableFootprint {
  return generateCourtyard({ ...footprint, pads: padArrayPads(options) });
}
