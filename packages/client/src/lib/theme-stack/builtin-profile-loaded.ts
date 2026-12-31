import { BUILTIN_PROFILES } from './part-01';

export function builtinProfileLoaded(id: string): boolean {
  const profile = BUILTIN_PROFILES.find((p) => p.manifest.id === id);
  return !profile || Object.keys(profile.layers).length > 0;
}
