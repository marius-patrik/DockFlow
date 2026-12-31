import type { BlenderAddon } from '../scene-types';
import { BUNDLED_ADDONS } from './scripting-catalogue';

export function bundledAddons(): BlenderAddon[] {
  return BUNDLED_ADDONS.map(([id, name, category]) => ({
    id,
    name,
    version: '1.0.0',
    category,
    description: `Bundled ${name} add-on (parity catalogue).`,
    enabled: id === 'node_wrangler',
    bundled: true,
    repository: 'bundled',
    preferences: {},
  }));
}
