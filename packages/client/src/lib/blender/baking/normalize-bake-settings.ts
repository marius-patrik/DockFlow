import { MAX_IMAGE_SIZE } from '../images';
import { BAKE_TYPES, type BakeSettings, type BakeType } from './baking-types';
import { clamp } from './clamp';

export function normalizeBakeSettings(value: unknown): BakeSettings {
  const raw = (value ?? {}) as Partial<BakeSettings>;
  const passes = (raw.passes ?? {}) as Partial<BakeSettings['passes']>;
  return {
    type: BAKE_TYPES.includes(raw.type as BakeType) ? (raw.type as BakeType) : 'combined',
    width: Math.round(clamp(raw.width ?? 256, 16, MAX_IMAGE_SIZE)),
    height: Math.round(clamp(raw.height ?? 256, 16, MAX_IMAGE_SIZE)),
    margin: Math.round(clamp(raw.margin ?? 16, 0, 64)),
    clear: raw.clear !== false,
    uvMap: typeof raw.uvMap === 'string' ? raw.uvMap.slice(0, 100) : '',
    selectedToActive: raw.selectedToActive === true,
    extrusion: clamp(raw.extrusion ?? 0, 0, 100),
    rayDistance: clamp(raw.rayDistance ?? 0, 0, 1000),
    cageObjectId:
      typeof raw.cageObjectId === 'string' && raw.cageObjectId ? raw.cageObjectId : null,
    udimTile: Math.round(clamp(raw.udimTile ?? 1001, 1001, 1100)),
    passes: {
      direct: passes.direct !== false,
      indirect: passes.indirect !== false,
      color: passes.color !== false,
    },
    namingPattern:
      typeof raw.namingPattern === 'string' && raw.namingPattern.trim()
        ? raw.namingPattern.slice(0, 200)
        : '{object}_{type}',
  };
}
