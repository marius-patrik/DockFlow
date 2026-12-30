import type { DropCap } from './building-block-types';

export function dropCapAttrs(dropCap: DropCap | null): Record<string, unknown> {
  if (!dropCap?.mode) {
    return {
      dropCapMode: null,
      dropCapLines: null,
      dropCapDistanceCm: null,
      dropCapFont: null,
    };
  }
  return {
    dropCapMode: dropCap.mode,
    dropCapLines: dropCap.lines,
    dropCapDistanceCm: dropCap.distanceCm,
    dropCapFont: dropCap.fontFamily || null,
  };
}
