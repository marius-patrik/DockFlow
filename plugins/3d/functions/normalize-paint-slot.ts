import { PAINT_BLEND_MODES, PAINT_CHANNELS } from './images';
import { clamp } from './images-clamp';
import { pick } from './images-pick';
import type { BlenderPaintBlendMode, BlenderPaintChannel, BlenderPaintSlot } from './scene-types';

export function normalizePaintSlot(value: unknown, imageIds: Set<string>): BlenderPaintSlot {
  const m = (value ?? {}) as Partial<BlenderPaintSlot>;
  return {
    id: typeof m.id === 'string' && m.id ? m.id.slice(0, 100) : 'paint-slot',
    name: typeof m.name === 'string' && m.name.trim() ? m.name.trim().slice(0, 200) : 'Paint Slot',
    channel: pick<BlenderPaintChannel>(PAINT_CHANNELS, m.channel, 'baseColor'),
    imageId: m.imageId && imageIds.has(m.imageId) ? m.imageId : null,
    blendMode: pick<BlenderPaintBlendMode>(PAINT_BLEND_MODES, m.blendMode, 'mix'),
    opacity: clamp(m.opacity, 0, 1, 1),
    uvMap: typeof m.uvMap === 'string' ? m.uvMap.slice(0, 100) : '',
  };
}
