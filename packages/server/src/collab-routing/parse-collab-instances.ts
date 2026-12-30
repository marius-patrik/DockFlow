import type { CollabInstance } from './route-document-owner';

/**
 * Parse `DOCKFLOW_COLLAB_INSTANCES`: comma-separated
 * `id=https://origin[;weight]` entries naming every instance that may
 * own a collaboration room (database.md §22). Empty/unset means a
 * single instance owns everything. Malformed entries, duplicate ids
 * and non-positive weights refuse by name — a silently dropped
 * instance would split a document room across servers.
 */
export function parseCollabInstances(raw: string | undefined): CollabInstance[] {
  if (!raw?.trim()) return [];
  const instances: CollabInstance[] = [];
  const seen = new Set<string>();
  for (const entry of raw.split(',')) {
    const trimmed = entry.trim();
    const eq = trimmed.indexOf('=');
    const id = eq > 0 ? trimmed.slice(0, eq).trim() : '';
    const rest = eq > 0 ? trimmed.slice(eq + 1).trim() : '';
    const [urlPart, weightPart, ...extra] = rest.split(';');
    const url = (urlPart ?? '').replace(/\/+$/, '');
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error(`DOCKFLOW_COLLAB_INSTANCES entry "${trimmed}" has no valid origin URL`);
    }
    if (!id || extra.length > 0 || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) {
      throw new Error(`DOCKFLOW_COLLAB_INSTANCES entry "${trimmed}" is malformed`);
    }
    if (seen.has(id)) {
      throw new Error(`DOCKFLOW_COLLAB_INSTANCES lists instance "${id}" twice`);
    }
    const weight = weightPart === undefined ? 1 : Number(weightPart);
    if (!Number.isFinite(weight) || weight <= 0) {
      throw new Error(`DOCKFLOW_COLLAB_INSTANCES entry "${trimmed}" has a non-positive weight`);
    }
    seen.add(id);
    instances.push({ id, url: parsed.origin, weight });
  }
  return instances;
}
