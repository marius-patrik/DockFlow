import type { IconPackMapping } from './icon-pack-types';
import { iconVariantPrefix } from './icon-variant-prefix';
import type { IconThemeVariant } from './resolve-icon-theme-variant';

/**
 * Folder icon resolution: a per-name mapping (`folder:<name>` /
 * `folder-open:<name>`) wins over the generic `folder` / `folder-open`
 * mapping; an open folder falls back to its closed per-name icon before
 * the generic open icon, so a pack that only ships closed folder art
 * still shows it while expanded. The active variant table
 * (`light:`/`highcontrast:` keys) overrides per key and falls through
 * to the base mapping at every step, mirroring file resolution.
 */
export function resolveFolderIconMapping(
  mappings: Record<string, IconPackMapping>,
  name: string | undefined,
  open: boolean | undefined,
  variant?: IconThemeVariant,
): IconPackMapping | undefined {
  const prefix = iconVariantPrefix(variant);
  const lookup = (key: string) =>
    (prefix ? mappings[`${prefix}${key}`] : undefined) ?? mappings[key];
  const lower = name?.trim().toLowerCase();
  if (lower) {
    if (open) {
      const openNamed = lookup(`folder-open:${lower}`);
      if (openNamed) return openNamed;
    }
    const named = lookup(`folder:${lower}`);
    if (named) return named;
  }
  if (open) {
    const openGeneric = lookup('folder-open');
    if (openGeneric) return openGeneric;
  return lookup('folder');
}
/** Strangler shim: canonical implementation lives in @dockflow/lib
 * (shell closure enabling explorer components/panel move). Import from
 * '@dockflow/lib/icon-pack/resolve-folder-icon-mapping' in new code. */
export * from '@dockflow/lib/icon-pack/resolve-folder-icon-mapping';
