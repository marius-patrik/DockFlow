import type { IconPackMapping } from './icon-pack-types';

/**
 * Folder icon resolution: a per-name mapping (`folder:<name>` /
 * `folder-open:<name>`) wins over the generic `folder` / `folder-open`
 * mapping; an open folder falls back to its closed per-name icon before
 * the generic open icon, so a pack that only ships closed folder art
 * still shows it while expanded.
 */
export function resolveFolderIconMapping(
  mappings: Record<string, IconPackMapping>,
  name: string | undefined,
  open: boolean | undefined,
  variant?: 'light' | 'highContrast' | null | undefined,
): IconPackMapping | undefined {
  const prefix = variant ? `${variant.toLowerCase()}:` : '';
  const lookup = (key: string) =>
    (prefix ? mappings[`${prefix}${key}`] : undefined) ?? mappings[key];
  const lower = name?.trim().toLowerCase();
  if (lower) {
    if (open && lookup(`folder-open:${lower}`)) return lookup(`folder-open:${lower}`);
    if (lookup(`folder:${lower}`)) return lookup(`folder:${lower}`);
  }
  if (open && lookup('folder-open')) return lookup('folder-open');
  return lookup('folder');
}
