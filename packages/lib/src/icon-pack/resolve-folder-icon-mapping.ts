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
): IconPackMapping | undefined {
  const lower = name?.trim().toLowerCase();
  if (lower) {
    if (open && mappings[`folder-open:${lower}`]) return mappings[`folder-open:${lower}`];
    if (mappings[`folder:${lower}`]) return mappings[`folder:${lower}`];
  }
  if (open && mappings['folder-open']) return mappings['folder-open'];
  return mappings.folder;
}
