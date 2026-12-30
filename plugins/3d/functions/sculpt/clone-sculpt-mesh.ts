import type { BlenderMesh, Vec3 } from '@/lib/blender/scene-types/object-types';
import { sculptDataOf } from './sculpt-data-of';
import { clamp } from './sculpt-types';

export function cloneSculptMesh(mesh: BlenderMesh): BlenderMesh {
  return {
    vertices: mesh.vertices.map((v) => [...v] as Vec3),
    faces: mesh.faces.map((f) => [...f]),
    shadeSmooth: mesh.shadeSmooth,
    sculpt: sculptDataOf(mesh),
    // Paint data (slice 17) rides along every sculpt clone so weight
    // groups/palettes survive sculpt operators; paint.ts owns the
    // alignment repair, here lengths are preserved as-is.
    ...(mesh.paint
      ? {
          paint: {
            vertexGroups: mesh.paint.vertexGroups.map((group) => ({
              name: group.name,
              weights: mesh.vertices.map((_, i) => clamp(group.weights[i] ?? 0, 0, 1)),
              ...(group.locked ? { locked: true } : {}),
            })),
            ...(mesh.paint.activeGroup ? { activeGroup: mesh.paint.activeGroup } : {}),
            palettes: mesh.paint.palettes.map((palette) => ({
              name: palette.name,
              colors: palette.colors.map((c) => [...c] as Vec3),
            })),
          },
        }
      : {}),
  };
}
