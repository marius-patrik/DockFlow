import { ensureBuiltinProfile } from './ensure-builtin-profile';
import { BUILTIN_PROFILES } from './part-01';

/**
 * Load every lazy built-in. Profile activation does this so a bucket
 * captured from another profile's look can be recognised and repaired
 * (repairPoisonedSnapshot) instead of restored.
 */
export async function ensureAllBuiltinProfiles(): Promise<boolean> {
  const results = await Promise.all(
    BUILTIN_PROFILES.map((profile) => ensureBuiltinProfile(profile.manifest.id)),
  );
  return results.some(Boolean);
}
