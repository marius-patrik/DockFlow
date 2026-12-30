import type { PluginEnableState } from './enable-state-types';
import { isPluginId } from './is-plugin-id';
import { type DiscoveredPlugin, type PluginIndex, type PluginIndexDiagnostic, type PluginIndexEntry } from './plugin-index-types';
import { resolvePluginLoadOrder } from './resolve-plugin-load-order';

/**
 * Compose the plugin index from a folder scan plus persisted
 * enable/order state (Cordis plan D4, issue #570). One pure
 * function is the whole merge, used identically for the build-time
 * generated index, the `.data` runtime scan and tests: deleting
 * the index and regenerating it loses nothing, because the folder
 * is the source of truth and persisted state is only choices
 * layered on top.
 *
 * Failure is per-entry, never whole-index. An invalid folder id, a
 * folder/manifest id mismatch, an unreadable manifest, a missing
 * declared entry file and a duplicate id each exclude the entry
 * with a named diagnostic while siblings compose normally; a
 * duplicate excludes every claimant, so an in-tree plugin and a
 * `.data` folder with the same id never silently shadow each
 * other. Scope resolution is not reimplemented here: surviving ids
 * in folder order go to `resolvePluginLoadOrder` with the
 * persisted state, and each resolved
 * `{enabled, enabledSource, loadIndex}` attaches to its entry.
 * Persisted ids whose folder is absent produce no entry and stay
 * untouched in state, so re-adding the folder restores the choice
 * and position. Zero discovered plugins composes to an empty
 * index; core boots on that composition.
 */
export function composePluginIndex(
  discovered: readonly DiscoveredPlugin[],
  state: PluginEnableState,
): PluginIndex {
  const diagnostics: PluginIndexDiagnostic[] = [];
  const claimants = new Map<string, DiscoveredPlugin[]>();
  for (const found of discovered) {
    const group = claimants.get(found.folderId) ?? [];
    group.push(found);
    claimants.set(found.folderId, group);
  }

  const valid: DiscoveredPlugin[] = [];
  for (const found of discovered) {
    const group = claimants.get(found.folderId) ?? [];
    if (group.length > 1) continue;
    const reason = exclusionReason(found);
    if (reason === null) {
      valid.push(found);
    } else {
      diagnostics.push({ pluginId: found.folderId, paths: [found.path], reason });
    }
  }
  for (const [folderId, group] of claimants) {
    if (group.length < 2) continue;
    diagnostics.push({
      pluginId: folderId,
      paths: group.map((found) => found.path),
      reason: `duplicate plugin id claimed by ${group.map((found) => found.path).join(' and ')}`,
    });
  }

  const byId = new Map(valid.map((found) => [found.folderId, found]));
  const entries: PluginIndexEntry[] = resolvePluginLoadOrder(
    valid.map((found) => found.folderId),
    state,
  ).map((resolved) => {
    const found = byId.get(resolved.id) as DiscoveredPlugin;
    return {
      id: resolved.id,
      source: found.source,
      path: found.path,
      // Valid entries always carry a manifest; exclusionReason
      // already turned a null manifest into a diagnostic.
      manifest: found.manifest as NonNullable<DiscoveredPlugin['manifest']>,
      enabled: resolved.enabled,
      enabledSource: resolved.enabledSource,
      loadIndex: resolved.loadIndex,
    };
  });
  return { entries, diagnostics };
}

/** Why a single-claimant folder is excluded, or null when it composes. */
function exclusionReason(found: DiscoveredPlugin): string | null {
  if (!isPluginId(found.folderId)) return `invalid plugin id: ${found.folderId}`;
  if (found.manifest === null) {
    return found.manifestError ?? 'manifest unreadable or schema-invalid';
  }
  if (found.manifest.id !== found.folderId) {
    return `manifest id ${found.manifest.id} does not equal folder name ${found.folderId}`;
  }
  const missing = found.missingEntries ?? [];
  if (missing.length > 0) return `missing declared entry file: ${missing.join(', ')}`;
  return null;
}
