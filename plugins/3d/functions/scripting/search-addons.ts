import type { BlenderAddon, BlenderScripting } from '../scene-types';

export function searchAddons(
  scripting: BlenderScripting,
  query: string,
  category = '',
): BlenderAddon[] {
  const needle = query.trim().toLowerCase();
  return scripting.addons.filter(
    (addon) =>
      (!category || addon.category === category) &&
      (!needle ||
        addon.name.toLowerCase().includes(needle) ||
        addon.id.includes(needle) ||
        addon.description.toLowerCase().includes(needle)),
  );
}
