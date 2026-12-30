import { DROP_CAP_MODES, type DropCap, type DropCapMode } from './building-block-types';
import { clamp } from './clamp';
import { text } from './text';

export function normalizeDropCap(attrs: Record<string, unknown> | undefined): DropCap {
  return {
    mode: DROP_CAP_MODES.includes(attrs?.dropCapMode as DropCapMode)
      ? (attrs?.dropCapMode as DropCapMode)
      : null,
    lines: Math.round(clamp(attrs?.dropCapLines, 3, 1, 10)),
    distanceCm: clamp(attrs?.dropCapDistanceCm, 0.25, 0, 2),
    fontFamily: text(attrs?.dropCapFont, '', 100),
  };
}
