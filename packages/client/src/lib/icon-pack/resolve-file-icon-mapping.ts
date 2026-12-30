import type { IconPackMapping } from './icon-pack-types';
import { iconVariantPrefix } from './icon-variant-prefix';
import type { IconThemeVariant } from './resolve-icon-theme-variant';

/**
 * File icon resolution in VS Code's order (plan §1): exact filename
 * (incl. parent-path-prefixed keys) → longest extension match
 * (`d.ts` beats `ts`) → `language:<id>` → generic `file`. The
 * active variant (`light:`/`highcontrast:` keys from a theme's
 * variant tables) overrides per key and falls through to the base
 * mapping at every step.
 */
export function resolveFileIconMapping(
  mappings: Record<string, IconPackMapping>,
  name: string,
  options?: {
    path?: string | undefined;
    languageId?: string | undefined;
    variant?: IconThemeVariant | undefined;
    /** Set false when the caller applies its own generic fallback order. */
    includeGeneric?: boolean | undefined;
  },
): IconPackMapping | undefined {
  const prefix = iconVariantPrefix(options?.variant);
  const lookup = (key: string) =>
    (prefix ? mappings[`${prefix}${key}`] : undefined) ?? mappings[key];
  const lower = name.toLowerCase();
  const path = options?.path?.replace(/\\/g, '/').toLowerCase();
  if (path) {
    // Parent-path-prefixed fileNames, longest path suffix first.
    const parts = path.split('/').filter(Boolean);
    for (let start = 0; start < parts.length - 1; start++) {
      const hit = lookup(parts.slice(start).join('/'));
      if (hit) return hit;
    }
  }
  const byName = lookup(lower);
  if (byName) return byName;
  const segments = lower.split('.');
  for (let start = 1; start < segments.length; start++) {
    const hit = lookup(segments.slice(start).join('.'));
    if (hit) return hit;
  if (options?.languageId) {
    const hit = lookup(`language:${options.languageId.toLowerCase()}`);
  return options?.includeGeneric === false ? undefined : lookup('file');
}
/** Strangler shim: canonical implementation lives in @dockflow/lib
 * (shell closure enabling explorer components/panel move). Import from
 * '@dockflow/lib/icon-pack/resolve-file-icon-mapping' in new code. */
export * from '@dockflow/lib/icon-pack/resolve-file-icon-mapping';
