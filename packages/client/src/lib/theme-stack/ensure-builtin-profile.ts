import { builtinProfileLoaded } from './builtin-profile-loaded';
import { BUILTIN_PROFILES, builtinLayerLoaders, builtinLoadPromises } from './part-01';

/** Load a built-in profile's layer documents. Resolves true when this
 * call loaded them (false when already loaded / not a lazy built-in). */
export function ensureBuiltinProfile(id: string): Promise<boolean> {
  const loader = builtinLayerLoaders[id];
  if (!loader || builtinProfileLoaded(id)) return Promise.resolve(false);
  let promise = builtinLoadPromises.get(id);
  if (!promise) {
    promise = loader().then(
      (layers) => {
        const profile = BUILTIN_PROFILES.find((p) => p.manifest.id === id);
        if (profile) profile.layers = layers;
        return true;
      },
      (error: unknown) => {
        // A failed load (e.g. a malformed layer document) must not be
        // cached forever: evict so the next activation retries.
        builtinLoadPromises.delete(id);
        throw error;
      },
    );
    builtinLoadPromises.set(id, promise);
  }
  return promise;
}
