import type { SlideShape } from '@/lib/slide-model';

export function toggleListType(shape: SlideShape, type: 'bullet' | 'number'): Partial<SlideShape> {
  return { listType: shape.listType === type ? 'none' : type };
}
