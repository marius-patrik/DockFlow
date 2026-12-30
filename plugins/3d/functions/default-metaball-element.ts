import type { BlenderMetaballElement, MetaballElementType, Vec3 } from './scene-types';

export function defaultMetaballElement(
  type: MetaballElementType,
  co: Vec3 = [0, 0, 0],
): BlenderMetaballElement {
  return {
    type,
    co,
    rotation: [0, 0, 0],
    radius: 1,
    stiffness: 2,
    size:
      type === 'capsule'
        ? [0, 0, 0.6]
        : type === 'plane'
          ? [0.6, 0.6, 0]
          : type === 'ellipsoid'
            ? [1, 0.6, 0.6]
            : type === 'cube'
              ? [0.4, 0.4, 0.4]
              : [0, 0, 0],
    negative: false,
  };
}
