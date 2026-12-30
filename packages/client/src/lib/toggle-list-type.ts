import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function toggleListType(shape: SlideShape, type: 'bullet' | 'number'): Partial<SlideShape> {
  return { listType: shape.listType === type ? 'none' : type };
}
