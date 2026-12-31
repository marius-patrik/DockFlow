import { parseIllustratorWorkspaceSettingsPatch } from './parse-illustrator-workspace-settings-patch';
import type { IllustratorProfileLayer } from './workspace-settings-types';

const MAX_PROFILE_LAYERS = 64;

/**
 * Validate/normalise the named layer list: entries without a name
 * or without any usable settings field drop, ids dedupe with a
 * numeric suffix, order is preserved (it is the stack order).
 */
export function parseIllustratorProfileLayers(value: unknown): IllustratorProfileLayer[] {
  if (!Array.isArray(value)) return [];
  const layers: IllustratorProfileLayer[] = [];
  const usedIds = new Set<string>();
  for (const entry of value) {
    if (layers.length >= MAX_PROFILE_LAYERS) break;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    if (typeof record.name !== 'string' || !record.name.trim()) continue;
    const settings = parseIllustratorWorkspaceSettingsPatch(record.settings);
    if (Object.keys(settings).length === 0) continue;
    const name = record.name.trim().slice(0, 80);
    const slug =
      name
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'profile-layer';
    const baseId = typeof record.id === 'string' && record.id ? record.id.slice(0, 80) : slug;
    let id = baseId;
    for (let suffix = 2; usedIds.has(id); suffix += 1) id = `${baseId}-${suffix}`;
    usedIds.add(id);
    layers.push({ id, name, enabled: record.enabled !== false, settings });
  }
  return layers;
}
