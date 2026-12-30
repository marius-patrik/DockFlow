/**
 * Which plugins the folder currently makes available, in folder
 * order (Cordis plan decision D3, issue #570): availability is
 * dictated by the plugin folder, never by stored state. The
 * server plugin loader (`plugin-loader.ts`) registers its composed
 * scan here at boot and on every folder change; before it
 * registers, no plugin is available and enable state resolves to
 * an empty load order while stored choices stay intact.
 */

export type PluginAvailabilityProvider = () => readonly string[];

export interface PluginDiagnostic {
  pluginId: string;
  paths: string[];
  reason: string;
}

let provider: PluginAvailabilityProvider | null = null;
let diagnosticsProvider: (() => readonly PluginDiagnostic[]) | null = null;

/** Register the folder scan; returns a function that unregisters it. */
export function registerPluginAvailability(
  next: PluginAvailabilityProvider,
  diagnostics?: () => readonly PluginDiagnostic[],
): () => void {
  provider = next;
  diagnosticsProvider = diagnostics ?? null;
  return () => {
    if (provider === next) {
      provider = null;
      diagnosticsProvider = null;
    }
  };
}

/** Available plugin ids in folder order, deduplicated. */
export function availablePluginIds(): string[] {
  return [...new Set(provider?.() ?? [])];
}

/** Per-entry composition/load diagnostics from the latest scan. */
export function pluginDiagnostics(): PluginDiagnostic[] {
  return [...(diagnosticsProvider?.() ?? [])];
}
