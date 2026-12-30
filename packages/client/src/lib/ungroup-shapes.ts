import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function ungroupShapes(shapes: SlideShape[], ids: string[]): SlideShape[] {
  const groups = new Set(
    shapes.filter((s) => ids.includes(s.id) && s.groupId).map((s) => s.groupId),
  );
  return shapes.map((s) => (groups.has(s.groupId) ? { ...s, groupId: '' } : s));
}
