import { clamp } from './scene-objects-clamp';
import type { BlenderEmpty } from './scene-types';

export function normalizeEmpty(empty: BlenderEmpty): BlenderEmpty {
  return {
    ...empty,
    displaySize: clamp(empty.displaySize, 0.001, 1000, 1),
    imageOpacity: clamp(empty.imageOpacity, 0, 1, 1),
    imageOffset: [clamp(empty.imageOffset[0], -1, 1, 0), clamp(empty.imageOffset[1], -1, 1, 0)],
  };
}
