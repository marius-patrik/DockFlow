import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

/** All shape ids in the same group as `id` (just itself when ungrouped). */
export function groupMemberIds(shapes: SlideShape[], id: string): string[] {
  const shape = shapes.find((s) => s.id === id);
  if (!shape?.groupId) return [id];
  return shapes.filter((s) => s.groupId === shape.groupId).map((s) => s.id);
}
