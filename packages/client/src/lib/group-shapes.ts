import { newSlideId, type SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

/** Group shapes under one group id; returns the new shapes + group id. */
export function groupShapes(
  shapes: SlideShape[],
  ids: string[],
): { shapes: SlideShape[]; groupId: string } {
  const groupId = ids.length > 1 ? newSlideId() : '';
  return {
    groupId,
    shapes: shapes.map((s) => (ids.includes(s.id) ? { ...s, groupId } : s)),
  };
}
