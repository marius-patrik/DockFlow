import { FONT_FEATURES } from './font-features';

/** Serialise feature toggles; empty map is `normal`, known order first. */
export function serializeFontFeatures(features: Record<string, boolean>): string {
  const known = FONT_FEATURES.map((feature) => feature.tag).filter((tag) => tag in features);
  const extra = Object.keys(features)
    .filter((tag) => !known.includes(tag))
    .sort();
  const tags = [...known, ...extra];
  if (tags.length === 0) return 'normal';
  return tags.map((tag) => `"${tag}" ${features[tag] ? 1 : 0}`).join(', ');
}
