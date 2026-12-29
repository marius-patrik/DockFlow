/**
 * Which plugins the folder currently makes available, in folder
 * order (Cordis plan decision D3, issue #570): availability is
 * dictated by the plugin folder, never by stored state. The
 * runtime drop-in loader registers its scan here; until a loader
 * registers, no plugin is available and enable state resolves to
 * an empty load order while stored choices stay intact.
 */

export type PluginAvailabilityProvider = () => readonly string[];

let provider: PluginAvailabilityProvider | null = null;

/** Register the folder scan; returns a function that unregisters it. */
export function registerPluginAvailability(next: PluginAvailabilityProvider): () => void {
  provider = next;
  return () => {
    if (provider === next) provider = null;
  };
}

/** Available plugin ids in folder order, deduplicated. */
export function availablePluginIds(): string[] {
  return [...new Set(provider?.() ?? [])];
}
