import { type ProfileFolder, THEME_LAYER_KINDS, type ThemeLayerKind } from '@/lib/theme-stack';

export function profileSyncInput(profile: ProfileFolder) {
  const layers = {} as Record<ThemeLayerKind, Record<string, unknown>>;
  for (const kind of THEME_LAYER_KINDS) {
    const layer = profile.layers[kind];
    if (layer) layers[kind] = { ...layer };
  }
  return { manifest: profile.manifest, layers };
}
