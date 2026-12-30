import type { BlenderMesh, BlenderPaintData } from '../scene-types';
import { clampColor } from './clamp-color';
import { clamp } from './paint-types';

/** Paint data aligned to the mesh, repairing any length drift and
 * dropping duplicate group names (first wins). */
export function paintDataOf(mesh: BlenderMesh): BlenderPaintData {
  const seen = new Set<string>();
  const vertexGroups = (mesh.paint?.vertexGroups ?? [])
    .filter((group) => {
      if (!group.name || seen.has(group.name)) return false;
      seen.add(group.name);
      return true;
    })
    .slice(0, 256)
    .map((group) => ({
      name: group.name.slice(0, 100),
      weights: mesh.vertices.map((_, i) => clamp(group.weights[i] ?? 0, 0, 1)),
      ...(group.locked ? { locked: true } : {}),
    }));
  const activeGroup = vertexGroups.some((g) => g.name === mesh.paint?.activeGroup)
    ? mesh.paint?.activeGroup
    : vertexGroups[0]?.name;
  return {
    vertexGroups,
    ...(activeGroup ? { activeGroup } : {}),
    palettes: (mesh.paint?.palettes ?? []).slice(0, 64).map((palette) => ({
      name: (palette.name || 'Palette').slice(0, 100),
      colors: palette.colors.slice(0, 256).map((c) => clampColor(c, [1, 1, 1])),
    })),
  };
}
