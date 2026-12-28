/** Texture baking (slice 24, §8): rasterise an object's faces in
 * UV space server-side and shade every covered texel from the
 * evaluated shader graph + scene lights, writing into an image
 * data-block. Deterministic: same document + settings, same pixels.
 * Lighting is a documented approximation of Cycles (direct lights
 * with BVH shadow rays, hemisphere AO from geometry, active-world
 * environment), not a path tracer. */

export type { BakeResult, BakeSettings, BakeType, BakeTypeInfo } from './baking/part-01';
/** Split into declaration parts under ./baking/ so no single file is a god-file. */
export {
  BAKE_TYPE_CATALOGUE,
  BAKE_TYPES,
  bakeImageName,
  DEFAULT_BAKE_SETTINGS,
  normalizeBakeSettings,
} from './baking/part-01';
export { bakeObject } from './baking/part-02';
