import {
  type PluginDiagnostic,
  type PluginHostRegistration,
  pluginRegistrationHolder,
} from './plugin-availability';

/** Register the folder scan; returns a function that unregisters it. */
export function registerPluginAvailability(
  next: PluginHostRegistration | (() => readonly string[]),
  diagnostics?: () => readonly PluginDiagnostic[],
): () => void {
  const resolved: PluginHostRegistration =
    typeof next === 'function' ? { available: next, diagnostics } : next;
  pluginRegistrationHolder.current = resolved;
  return () => {
    if (pluginRegistrationHolder.current === resolved) pluginRegistrationHolder.current = null;
  };
}
