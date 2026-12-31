/** Texture baking (slice 24, §8): rasterise an object's faces in
 * UV space server-side and shade every covered texel from the
 * evaluated shader graph + scene lights, writing into an image
 * data-block. Deterministic: same document + settings, same pixels.
 * Lighting is a documented approximation of Cycles (direct lights
 * with BVH shadow rays, hemisphere AO from geometry, active-world
 * environment), not a path tracer. */

export { bakeImageName } from './baking/bake-image-name';
export { bakeObject } from './baking/bake-object';
export type {
  BakeSettings,
  BakeType,
} from './baking/baking-types';
export { BAKE_TYPE_CATALOGUE, BAKE_TYPES, DEFAULT_BAKE_SETTINGS } from './baking/baking-types';
export { normalizeBakeSettings } from './baking/normalize-bake-settings';
