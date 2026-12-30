import { pluginRegistrationHolder } from './plugin-availability';

/** Available plugin ids in folder order, deduplicated. */
export function availablePluginIds(): string[] {
  return [...new Set(pluginRegistrationHolder.current?.available() ?? [])];
}
