import type { Subpath } from '../model';
import type { PenAnchorInput } from './drawing-types';
import { penAnchor } from './pen-anchor';

export function buildPenSubpath(inputs: PenAnchorInput[], closed = false): Subpath {
  return { closed, anchors: inputs.map(penAnchor) };
}
