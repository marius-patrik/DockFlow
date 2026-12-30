import { availablePluginIds } from './available-plugin-ids';
import { type PluginCatalogEntry, pluginRegistrationHolder } from './plugin-availability';

/** Manifest catalog for the available plugins, in folder order. */
export function pluginCatalog(): PluginCatalogEntry[] {
  const available = new Set(availablePluginIds());
  const seen = new Set<string>();
  return (pluginRegistrationHolder.current?.catalog?.() ?? []).filter((entry) => {
    if (!available.has(entry.id) || seen.has(entry.id)) return false;
    seen.add(entry.id);
    return true;
  });
}
