import { type PluginDiagnostic, pluginRegistrationHolder } from './plugin-availability';

/** Per-entry composition/load diagnostics from the latest scan. */
export function pluginDiagnostics(): PluginDiagnostic[] {
  return [...(pluginRegistrationHolder.current?.diagnostics?.() ?? [])];
}
