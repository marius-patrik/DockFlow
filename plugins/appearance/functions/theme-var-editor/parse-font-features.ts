import { splitTopLevel } from './split-top-level';

/**
 * Parse `font-feature-settings` (`normal` or `"liga" 1, "tnum" 0`)
 * into a tag → enabled map. Null for var()/unrecognised values.
 */
export function parseFontFeatures(value: string): Record<string, boolean> | null {
  const trimmed = value.trim();
  if (trimmed === 'normal') return {};
  if (!trimmed || trimmed.startsWith('var(')) return null;
  const features: Record<string, boolean> = {};
  for (const part of splitTopLevel(trimmed)) {
    const match = part.trim().match(/^["']([\w-]{4})["'](?:\s+(on|off|0|1))?$/);
    if (!match) return null;
    features[match[1] ?? ''] = match[2] === undefined || match[2] === 'on' || match[2] === '1';
  }
  return features;
}
