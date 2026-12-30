import type { BlenderAddon } from '../scene-types';
import { str } from './str';

export function normalizeAddon(raw: Partial<BlenderAddon>, index: number): BlenderAddon {
  const preferences: BlenderAddon['preferences'] = {};
  if (raw.preferences && typeof raw.preferences === 'object')
    for (const [key, value] of Object.entries(raw.preferences).slice(0, 64))
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
        preferences[key.slice(0, 100)] = value;
  return {
    id: str(raw.id) || `addon-${index + 1}`,
    name: str(raw.name) || `Add-on ${index + 1}`,
    version: str(raw.version) || '0.1.0',
    category: str(raw.category) || 'System',
    description: str(raw.description),
    enabled: raw.enabled === true,
    bundled: raw.bundled === true,
    repository: str(raw.repository),
    preferences,
  };
}
